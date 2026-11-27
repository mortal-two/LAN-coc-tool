@echo off
setlocal
cd /d "%~dp0"
title 跑团助手 · 停止服务器
echo 正在通知本机端口 7788 的同步服务器退出……
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{ Invoke-RestMethod -Uri 'http://127.0.0.1:7788/shutdown' -Method Post -Body '{\"force\":true}' -ContentType 'text/plain' -TimeoutSec 3 | Out-Null; exit 0 }catch{ exit 1 }"
if errorlevel 1 (
  echo 没连上服务器——它多半已经停了，不用再关。
) else (
  echo 服务器已退出，端口 7788 释放。你的团本数据都存在浏览器本地，不受影响。
)
powershell -NoProfile -Command "Start-Sleep -Seconds 4"
exit /b
