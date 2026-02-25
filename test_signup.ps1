$body = '{"email":"testuser@gradeguard.dev","password":"password123","full_name":"Test User","role":"student"}'
try {
    $r = Invoke-RestMethod -Method POST -Uri "http://localhost:5000/api/auth/signup" `
        -Headers @{ "Content-Type" = "application/json" } `
        -Body $body
    Write-Host "SUCCESS!" -ForegroundColor Green
    $r | ConvertTo-Json
}
catch {
    Write-Host "ERROR: $($_.ErrorDetails.Message)" -ForegroundColor Red
}
