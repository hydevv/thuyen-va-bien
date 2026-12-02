@echo off
chcp 65001 >nul
title Thuyet trinh To 3 - Duong phu hanh
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
pause
