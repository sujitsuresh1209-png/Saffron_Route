@echo off
title SaffronRoute (local server)
cd /d "%~dp0"
where node >nul 2>nul && (node serve.js & goto :eof)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
