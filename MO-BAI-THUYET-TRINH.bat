@echo off
chcp 65001 >nul
title Thuyet trinh To 3 - Thuyen va bien
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
pause
