@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || goto fail
if not exist ".git" goto fail
where git.exe >nul 2>&1 || goto fail
git symbolic-ref --quiet --short HEAD | findstr /x /l "main" >nul || goto fail
git remote get-url origin | findstr /i /x /l "https://github.com/Tarund007/saveitshipit.git" >nul || goto fail
git diff --quiet HEAD -- || goto dirty
git diff --cached --quiet HEAD -- || goto dirty
git status --porcelain --untracked-files=normal >nul || goto fail
for /f "delims=" %%G in ('git status --porcelain --untracked-files^=normal') do goto dirty
echo Checking private repository...
(
git fetch --no-tags origin refs/heads/main || goto fail
git merge-base --is-ancestor HEAD FETCH_HEAD || goto fail
git merge --ff-only FETCH_HEAD || goto fail
echo Update complete. Reload saveitshipit at chrome://extensions/
pause
exit /b 0
)
:dirty
echo Stopped. Review local changes with git status before updating.
pause
exit /b 1
:fail
echo Update stopped. Check Git, origin, main branch, and GitHub access.
pause
exit /b 1
