"""Local browser regression: npm run dev -- --port 5187; npm run dev:b -- --port 5188.
Requires Python Playwright and Google Chrome. No Firebase credentials are used.
"""
from playwright.sync_api import sync_playwright, expect


def mock_auth(route):
    response = route.fetch()
    original = 'return onAuthStateChanged(init().auth, cb);'
    body = response.text()
    assert original in body
    body = body.replace(original, 'window.testAuth = cb; cb(null); return () => {};')
    route.fulfill(response=response, body=body)


def check_auth_transitions(browser, base, legacy=False):
    with browser.new_context() as context:
        # Use the actual Account observer and app, but isolate cloud calls from
        # this disposable auth fixture so nothing writes to production.
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        context.route('**/src/cloud/firebase.ts*', mock_auth)
        page = context.new_page()
        page.goto(base if legacy else base + '#/analytics')
        guest_button = page.get_by_role('button', name='Войти или зарегистрироваться', exact=True)
        expect(guest_button).to_be_visible(timeout=15000)
        page.wait_for_function('typeof window.testAuth === "function"')
        page.evaluate('window.testAuth({uid: "local-test", email: null, isAnonymous: true})')
        expect(guest_button).to_be_visible()
        page.evaluate('window.testAuth({uid: "local-test", email: "test@example.invalid", isAnonymous: false})')
        if legacy:
            expect(page.locator('#monitoring')).to_be_visible()
            page.locator('[data-tab="stats"]').click()
            expect(page.get_by_role('heading', name='Статистика по часам')).to_be_visible()
        else:
            expect(page.get_by_role('heading', name='Аналитика', exact=True)).to_be_visible()
            for url, heading in [('setup/new', 'Источник'), ('compare/period', 'Дополнительная аналитика')]:
                page.goto(base + '#/' + url)
                expect(page.get_by_role('heading', name=heading, exact=True)).to_be_visible()
            page.keyboard.press('Control+k')
            expect(page.get_by_role('dialog', name='Поиск')).to_be_visible()
        page.evaluate('window.testAuth(null)')
        expect(guest_button).to_be_visible()
        if legacy:
            expect(page.locator('[data-tab="stats"]')).to_be_hidden()
            expect(page.get_by_role('heading', name='Статистика по часам')).to_be_hidden()
        else:
            expect(page.get_by_role('dialog', name='Поиск')).to_be_hidden()
            expect(page.get_by_role('heading', name='Дополнительная аналитика')).to_be_hidden()
        print(f'{"B" if legacy else "A"}: анонимный Firebase-пользователь, вход и выход проверены')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    results = []
    with browser.new_context() as context:
        page = context.new_page()
        base = 'http://127.0.0.1:5187/'
        page.goto(base)
        menu = page.get_by_role('navigation', name='Основное меню')
        expect(menu).to_be_visible(timeout=15000)
        for name in ['Настройка камеры', 'Аналитика', 'Дополнительная аналитика', 'Записи', 'Запустить подсчёт Live']:
            if menu.get_by_role('link', name=name, exact=True).is_visible():
                results.append(f'A: для гостя видна ссылка «{name}»')
        expect(menu.get_by_role('button', name='Вход и Регистрация')).to_be_visible()
        for route in ['setup/new', 'setup/plan', 'setup/video', 'analytics', 'compare/period', 'live', 'records']:
            page.goto(base + '#/' + route)
            page.reload()
            expect(menu).to_be_visible(timeout=15000)
            if not page.get_by_role('button', name='Войти или зарегистрироваться', exact=True).is_visible():
                results.append(f'A: прямой маршрут #/{route} не показывает требование входа')
        page.keyboard.press('Control+k')
        if page.get_by_role('dialog', name='Поиск').is_visible():
            results.append('A: гостю доступен быстрый поиск по рабочим данным')
            page.keyboard.press('Escape')
        page.goto(base)
        page.reload()
        menu.get_by_role('button', name='Вход и Регистрация').click()
        dialog = page.get_by_role('dialog', name='Вход в Mantis')
        expect(dialog.get_by_role('button', name='Войти', exact=True)).to_be_visible()
        expect(dialog.get_by_role('button', name='Регистрация', exact=True)).to_be_visible()
        print('A: форма входа и регистрации доступна')
    with browser.new_context() as context:
        page = context.new_page()
        page.goto('http://127.0.0.1:5188/')
        account = page.locator('#btn-account')
        expect(account).to_be_visible(timeout=15000)
        for tab in ['check', 'monitoring', 'stats', 'records', 'sites', 'demo']:
            if page.locator(f'[data-tab="{tab}"]').is_visible():
                results.append(f'B: гостю видна вкладка {tab}')
        if page.locator('#monitoring').is_visible() or page.locator('main.layout').is_visible():
            results.append('B: гостю видна рабочая область')
        account.click()
        expect(page.locator('#btn-signin')).to_be_visible()
        expect(page.locator('#btn-signup')).to_be_visible()
        print('B: форма входа и регистрации доступна')
    assert not results, '\n' + '\n'.join(results)
    print('Гостевой доступ: обе версии прошли проверку')
    check_auth_transitions(browser, 'http://127.0.0.1:5187/')
    check_auth_transitions(browser, 'http://127.0.0.1:5188/', legacy=True)
