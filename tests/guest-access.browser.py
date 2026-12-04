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


def guest_preview(page, heading, action):
    preview = page.locator('.guest-preview')
    expect(preview.get_by_role('heading', name=heading, exact=True)).to_be_visible(timeout=15000)
    expect(preview.get_by_role('button', name=action, exact=True)).to_be_visible()
    expect(preview.get_by_role('button', name=action, exact=True)).to_be_disabled()
    expect(preview.get_by_role('button', name='Войти или зарегистрироваться', exact=True)).to_be_enabled()
    expect(preview.locator('input[type="file"], video, canvas')).to_have_count(0)


def check_auth_transitions(browser, base, legacy=False):
    with browser.new_context() as context:
        context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else route.abort())
        context.route('**/src/cloud/firebase.ts*', mock_auth)
        context.add_init_script('''window.cameraCalls = 0;
            if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => {
                window.cameraCalls++; return Promise.reject(new Error("test"));
            };''')
        billing_requests = []
        context.on('request', lambda request: billing_requests.append(request.url) if '/api/billing/' in request.url else None)
        page = context.new_page()
        page.goto(base if legacy else base + '#/setup/video')
        page.wait_for_function('typeof window.testAuth === "function"')
        page.evaluate('window.testAuth({uid: "local-test", email: null, isAnonymous: true})')
        if legacy:
            for tab, heading, action in [
                ('monitoring', 'Мониторинг', 'Запустить подсчёт'), ('check', 'Анализ', 'Выбрать видео'),
                ('records', 'Записи', 'Воспроизвести'), ('stats', 'Статистика', 'Отчёт PDF'),
            ]:
                page.locator(f'[data-tab="{tab}"]').click()
                guest_preview(page, heading, action)
                expect(page.locator('#monitoring, #stats, main.layout').filter(visible=True)).to_have_count(0)
        else:
            guest_preview(page, 'Проверка на видеофайле', 'Выбрать видео')
            menu = page.get_by_role('navigation', name='Основное меню')
            for name, heading, action in [
                ('Настройка камеры', 'Настройка камеры', 'Добавить камеру'),
                ('Запустить подсчёт Live', 'Live', 'Запустить подсчёт'),
                ('Аналитика', 'Аналитика', 'Отчёт PDF'),
                ('Дополнительная аналитика', 'Дополнительная аналитика', 'Отчёт для клиента'),
                ('Записи', 'Записи', 'Воспроизвести'),
            ]:
                menu.get_by_role('link', name=name, exact=True).click()
                guest_preview(page, heading, action)
            page.goto(base + '#/analytics')
            page.keyboard.press('Control+k')
            expect(page.get_by_role('dialog', name='Поиск')).to_have_count(0)
        assert page.evaluate('window.cameraCalls') == 0
        assert not billing_requests
        page.locator('.guest-preview').get_by_role('button', name='Войти или зарегистрироваться').click()
        if legacy:
            expect(page.locator('#btn-signin')).to_be_visible()
            expect(page.locator('#btn-signup')).to_be_visible()
            page.locator('#account-dialog').press('Escape')
        else:
            dialog = page.get_by_role('dialog', name='Вход в Mantis')
            expect(dialog.get_by_role('button', name='Войти', exact=True)).to_be_visible()
            expect(dialog.get_by_role('button', name='Регистрация', exact=True)).to_be_visible()
            dialog.get_by_role('button', name='Закрыть').click()
        page.evaluate('window.testAuth({uid: "local-test", email: "test@example.invalid", isAnonymous: false})')
        expect(page.locator('.guest-preview')).to_be_hidden()
        if legacy:
            page.locator('[data-tab="stats"]').click()
            expect(page.get_by_role('heading', name='Статистика по часам')).to_be_visible()
        else:
            expect(page.get_by_role('button', name='Отчёт PDF', exact=True)).to_be_enabled()
            page.keyboard.press('Control+k')
            expect(page.get_by_role('dialog', name='Поиск')).to_be_visible()
        page.evaluate('window.testAuth(null)')
        if legacy:
            page.locator('[data-tab="stats"]').click()
            guest_preview(page, 'Статистика', 'Отчёт PDF')
            expect(page.get_by_role('heading', name='Статистика по часам')).to_be_hidden()
        else:
            guest_preview(page, 'Аналитика', 'Отчёт PDF')
            expect(page.get_by_role('dialog', name='Поиск')).to_be_hidden()
        print(f'{"B" if legacy else "A"}: гостевые разделы, заблокированные действия, вход и выход проверены')


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    check_auth_transitions(browser, 'http://127.0.0.1:5187/')
    check_auth_transitions(browser, 'http://127.0.0.1:5188/', legacy=True)
