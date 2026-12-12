"""Local browser regression: npm run dev -- --port 5187; npm run dev:b -- --port 5188.
Requires Python Playwright and Google Chrome. No Firebase credentials are used.
"""
import json
import re
from playwright.sync_api import sync_playwright, expect


def mock_auth(route):
    response = route.fetch()
    original = 'return onAuthStateChanged(init().auth, cb);'
    body = response.text()
    assert original in body
    body = body.replace(original, 'window.testAuth = cb; cb(null); return () => {};')
    route.fulfill(response=response, body=body)


def mock_auth_signed(route):
    """Тот же модуль входа, но с постоянным токеном – чтобы вызвать /api/billing/*."""
    response = route.fetch()
    body = response.text()
    assert 'return onAuthStateChanged(init().auth, cb);' in body
    body = body.replace('return onAuthStateChanged(init().auth, cb);', 'window.testAuth = cb; cb(null); return () => {};')
    body, n = re.subn(r'const user = init\(\)\.auth\.currentUser;\s*if \(!user\) throw new Error\("Войдите в аккаунт"\);\s*return user\.getIdToken\(\);',
                      'return "test-session";', body)
    assert n == 1
    route.fulfill(response=response, body=body)


def locked(locator):
    expect(locator).to_be_visible(timeout=12000)
    expect(locator).to_be_disabled()


def check_auth_transitions(browser, base, legacy=False):
    with browser.new_context() as context:
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        context.route('**/src/cloud/firebase.ts*', mock_auth)
        context.add_init_script('''window.cameraCalls = window.printCalls = 0;
            window.print = () => window.printCalls++;
            if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => {
                window.cameraCalls++; return Promise.reject(new Error("test"));
            };''')
        billing_requests = []
        context.on('request', lambda request: billing_requests.append(request.url) if '/api/billing/' in request.url else None)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(base if legacy else base + '#/setup/video')
        page.wait_for_function('typeof window.testAuth === "function"')
        page.evaluate('window.testAuth({uid: "local-test", email: null, isAnonymous: true})')
        if legacy:
            control = page.locator('#stats-period input').first
            for tab, selector, button in [
                ('monitoring', '#monitoring', 'Запустить мониторинг'),
                ('check', 'main.layout', 'Включить камеру'),
                ('records', '#records', 'Воспроизвести'),
            ]:
                page.locator(f'[data-tab="{tab}"]').click()
                actual = page.locator(selector)
                locked(actual.get_by_role('button', name=button, exact=True))
            page.locator('[data-tab="check"]').click()
            expect(page.locator('#file')).to_be_disabled()
            page.locator('[data-tab="stats"]').click()
            expect(page.get_by_role('heading', name='Статистика по часам')).to_be_visible()
            expect(page.locator('#stats-period')).to_be_visible()
            expect(control).to_be_disabled()
        else:
            locked(page.get_by_role('button', name='Выбрать видео', exact=True))
            expect(page.locator('input[type="file"]')).to_be_disabled()
            page.locator('.drop').dispatch_event('drop', {'dataTransfer': page.evaluate_handle('new DataTransfer()')})
            menu = page.get_by_role('navigation', name='Основное меню')
            for name, actual, button in [
                ('Настройка камеры', '.cam-cards', 'Добавить камеру'),
                ('Запустить подсчёт Live', '.live-view', 'Запустить подсчёт'),
                ('Аналитика', '#funnel-h', 'Отчёт PDF'),
                ('Дополнительная аналитика', '.cmp-table', 'Отчёт для клиента'),
                ('Записи', '.rec-player', 'Воспроизвести'),
            ]:
                menu.get_by_role('link', name=name, exact=True).click()
                locked(page.get_by_role('button', name=button, exact=True))
                expect(page.locator(actual)).to_be_attached()
            menu.get_by_role('link', name='Настройка камеры', exact=True).click()
            nav = page.get_by_role('navigation', name='Экраны настройки камеры')
            nav.get_by_role('link', name='Источник').click()
            locked(page.get_by_role('radio', name='Видеофайл', exact=False))
            nav.get_by_role('link', name='План точки').click()
            expect(page.locator('.plan-editor-host canvas')).to_be_visible()
            menu.get_by_role('link', name='Аналитика', exact=True).click()
            control = page.get_by_role('button', name='Отчёт PDF', exact=True)
            control.dispatch_event('click')
            page.get_by_text('Что это значит', exact=True).dispatch_event('click')
            expect(page.locator('.ret-explain')).to_have_count(0)
            page.keyboard.press('Control+k')
            expect(page.get_by_role('dialog', name='Поиск')).to_have_count(0)
        assert page.evaluate('window.cameraCalls + window.printCalls') == 0
        assert not billing_requests
        notice = page.locator('.guest-notice')
        notice.get_by_role('button', name='Войти или зарегистрироваться').click()
        if legacy:
            expect(page.locator('#btn-signup')).to_be_visible()
            page.locator('#account-dialog').press('Escape')
        else:
            dialog = page.get_by_role('dialog', name='Вход в Mantis')
            expect(dialog.get_by_role('button', name='Регистрация', exact=True)).to_be_visible()
            dialog.get_by_role('button', name='Закрыть').click()
        page.evaluate('window.testAuth({uid: "local-test", email: "test@example.invalid", isAnonymous: false})')
        expect(notice).to_be_hidden()
        expect(control).to_be_enabled()
        page.evaluate('window.testAuth(null)')
        expect(notice).to_be_visible()
        expect(control).to_be_disabled()
        assert not errors, errors
        print(f'{"B" if legacy else "A"}: реальные экраны, блокировка действий и переключение сессии проверены')


def check_start_card(browser, base):
    with browser.new_context() as context:
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        context.route('**/src/cloud/firebase.ts*', mock_auth)
        page = context.new_page()
        page.goto(base + '#/start')
        page.wait_for_function('typeof window.testAuth === "function"')
        page.evaluate('window.testAuth(null)')
        steps = page.get_by_role('list', name='Начало работы').get_by_role('listitem')
        expect(steps).to_have_count(4)
        register = steps.nth(0).get_by_role('button', name='Зарегистрироваться', exact=True)
        expect(register).to_be_enabled(timeout=12000)
        for i, cta in [(1, 'Настроить камеру'), (2, 'Запустить подсчёт'), (3, 'Открыть аналитику')]:
            expect(steps.nth(i).get_by_role('button', name=cta, exact=True)).to_be_disabled()
        expect(steps.nth(0)).to_have_attribute('aria-current', 'step')
        register.click()
        dialog = page.get_by_role('dialog', name='Регистрация в Mantis')
        expect(dialog.get_by_role('button', name='Зарегистрироваться', exact=True)).to_be_visible()
        expect(dialog.get_by_role('button', name='Войти', exact=True)).to_be_visible()
        expect(page.locator('#pf-email')).to_be_focused()
        print('A: шаг 1 активен у гостя, «Зарегистрироваться» открывает форму регистрации, шаги 2–4 закрыты')


def check_free_plan_button(browser, base):
    """Профиль вошедшего: у «Старта» действие «Выбрать» подключает бесплатный тариф."""
    with browser.new_context() as context:
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        context.route('**/src/cloud/firebase.ts*', mock_auth_signed)
        account = {'balance': 0, 'plan': None, 'cameras': 1, 'annualUntil': None, 'paidUntil': None,
                   'status': 'none', 'trialUsed': False, 'autoRenew': True, 'card': None, 'autopayError': None}
        chosen = []

        def status(route):
            route.fulfill(status=200, content_type='application/json',
                          body=json.dumps({'account': account, 'now': 1_800_000_000_000, 'autopay': False, 'next': None, 'ledger': []}))

        def choose(route):
            chosen.append(json.loads(route.request.post_data))
            account.update({'plan': 'start', 'cameras': 1, 'status': 'active'})
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'account': account}))

        context.route('**/api/billing/status', status)
        context.route('**/api/billing/choose', choose)
        page = context.new_page()
        page.goto(base)
        page.wait_for_function('typeof window.testAuth === "function"')
        page.evaluate('window.testAuth({uid: "billing-test", email: "test@example.invalid", isAnonymous: false})')
        page.get_by_role('button', name='test@example.invalid', exact=False).click()
        modal = page.get_by_role('dialog', name='Профиль')
        plans = modal.get_by_role('radiogroup', name='Тариф')
        plans.get_by_role('radio', name=re.compile('Старт')).click()
        choose_btn = modal.get_by_role('button', name='Выбрать', exact=True)
        expect(choose_btn).to_be_enabled(timeout=12000)
        expect(modal.get_by_role('button', name=re.compile('^Оплатить'))).to_have_count(0)
        choose_btn.click()
        expect(modal.get_by_role('button', name='Выбран', exact=True)).to_be_disabled()
        assert chosen == [{'plan': 'start'}], chosen
        print('A: у «Старта» в профиле кнопка «Выбрать», после нажатия – «Выбран»')


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    check_free_plan_button(browser, 'http://127.0.0.1:5187/')
    check_start_card(browser, 'http://127.0.0.1:5187/')
    check_auth_transitions(browser, 'http://127.0.0.1:5187/')
    check_auth_transitions(browser, 'http://127.0.0.1:5188/', legacy=True)
