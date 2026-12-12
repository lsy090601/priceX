@echo off
setlocal
pushd "%~dp0" || exit /b 1
if /i "%~1"=="--check" goto check
echo PriceX - Android preview APK / Expo project seoy9/pricex
call npx.cmd --yes eas-cli@latest build --platform android --profile preview
set "result=%errorlevel%"
if not "%result%"=="0" echo Build could not finish. See the error above.
echo https://expo.dev/accounts/seoy9/projects/pricex/builds
pause
popd
exit /b %result%

:check
node -e "const a = require('./app.json').expo, p = require('./eas.json').build.preview; if (a.owner !== 'seoy9' || a.slug !== 'pricex' || p.android.buildType !== 'apk' || p.distribution !== 'internal' || !p.env.EXPO_PUBLIC_SUPABASE_URL || !p.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) process.exit(1); console.log('Preview APK configuration OK')"
set "result=%errorlevel%"
popd
exit /b %result%
