@echo off
setlocal
cd /d "%~dp0"
title 跑团助手 · 观察者端
start "" "%~dp0开始.html"
echo 已打开封面页「开始.html」，进控制台请点页面上的按钮。
echo 观察者端不需要装 Node，也不用开服——向守密人索取三样东西：
echo   1) 服务器地址 http://他的内网IP:7788  2) 团本房间名  3) 房间密码（若设了）
echo   另外要请他在控制台“联机”页勾上「允许观察者加入」，没勾进不来。
echo 这个窗口 5 秒后自己关掉。
powershell -NoProfile -Command "Start-Sleep -Seconds 5"
exit /b
