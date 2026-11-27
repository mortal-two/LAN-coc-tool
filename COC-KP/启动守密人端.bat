@echo off
setlocal
cd /d "%~dp0"
title 跑团助手 · 守密人端
rem 包里带了便携 node.exe，任意 Windows 电脑都能直接跑
set "NODEPATH=node.exe"
if not exist "node.exe" set "NODEPATH=node"
echo 正在检查后台同步服务器（端口 7788）……
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{ Invoke-RestMethod -Uri 'http://127.0.0.1:7788/alive' -Method Post -Body '{}' -ContentType 'text/plain' -TimeoutSec 2 | Out-Null; exit 1 }catch{ exit 0 }"
if errorlevel 1 (
  echo 服务器已经在跑，这次不重复启动。
) else (
  rem 隐藏启动：桌面上不留黑色命令行窗口，运行日志写到同目录 server.log
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%NODEPATH%' -ArgumentList 'server.js' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
  powershell -NoProfile -Command "Start-Sleep -Seconds 1"
  echo 已在后台启动同步服务器。
)
start "" "%~dp0开始.html"
echo 已打开封面页「开始.html」，进控制台请点页面上的按钮。
echo 要发给玩家三样东西：服务器地址 http://本机内网IP:7788（cmd 里 ipconfig 可查）、团本房间名、房间密码。
echo 关闭方式：关掉本工具的所有网页窗口，后台服务器约 12 秒后自动退出；也可双击「停止服务器.bat」。
echo 这个窗口 6 秒后自己关掉。
powershell -NoProfile -Command "Start-Sleep -Seconds 6"
exit /b
