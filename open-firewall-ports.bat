@echo off
echo Opening firewall ports for GradeGuard...
netsh advfirewall firewall add rule name="GradeGuard-3000" dir=in action=allow protocol=TCP localport=3000
netsh advfirewall firewall add rule name="GradeGuard-5000" dir=in action=allow protocol=TCP localport=5000
echo.
echo Done! Ports 3000 and 5000 are now open.
echo Other devices can now access: http://10.1.52.149:3000
pause
