@echo off
set NODE_OPTIONS=--experimental-sqlite
if not exist node_modules call npm install
call npm run dev
