@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
if not exist ".git" (
 echo Open this updater inside the Git clone.
 pause
 exit /b 1
)
(
powershell.exe -NoProfile -Command ^
 "$ErrorActionPreference='Stop';" ^
 "function RunGit { $step=$args[0]; $result = & git.exe @args; if ($LASTEXITCODE -ne 0) { throw ('Git failed at '+$step+'. See the message above.') }; return $result };" ^
 "try {" ^
 "if ((RunGit branch --show-current) -cne 'main') { throw 'Switch to the main branch first.' };" ^
 "$url=(RunGit remote get-url origin).TrimEnd('/');" ^
 "if ($url -notin @('https://github.com/Tarund007/saveitshipit.git','https://github.com/Tarund007/saveitshipit','git@github.com:Tarund007/saveitshipit.git')) { throw 'Unexpected origin. Check git remote -v.' };" ^
 "$changes=RunGit status --porcelain; if ($changes) { $changes; throw 'Local changes found. Review git status before updating.' };" ^
 "RunGit fetch --no-tags origin refs/heads/main;" ^
 "RunGit merge-base --is-ancestor HEAD FETCH_HEAD;" ^
 "RunGit merge --ff-only FETCH_HEAD;" ^
 "$v=(Get-Content -Raw manifest.json | ConvertFrom-Json).version; Write-Host ('On disk: '+$v+'   Folder: '+$PWD.Path); Write-Host 'Reload saveitshipit at chrome://extensions/'; exit 0" ^
 "} catch { Write-Host $_.Exception.Message; exit 1 }"
if errorlevel 1 (
 echo Update stopped. Keep this window open to read the error.
 pause
 exit /b 1
)
pause
exit /b 0
)
