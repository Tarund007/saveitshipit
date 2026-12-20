@echo off
cd /d "%~dp0" || exit /b 1
py -3.12 -m venv .venv || goto fail
set "PY=.venv\Scripts\python.exe"
"%PY%" -m pip install -r requirements.txt || goto fail
"%PY%" -m playwright install chromium || goto fail
"%PY%" tests\installed.py || goto fail
"%PY%" tests\browser.py || goto fail
"%PY%" tests\custom.py || goto fail
echo Browser checks passed.
pause
exit /b 0
:fail
echo Browser checks incomplete. Check the error above.
pause
exit /b 1
