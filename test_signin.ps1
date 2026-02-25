$body = '{"email":"testuser@gradeguard.dev","password":"password123"}'
try {
    $r = Invoke-RestMethod -Method POST -Uri "http://localhost:5000/api/auth/signin" `
        -Headers @{ "Content-Type" = "application/json" } `
        -Body $body
    Write-Host "SUCCESS!" -ForegroundColor Green
    Write-Host "Role: $($r.profile.role)"
    Write-Host "Token: $($r.session.access_token.Substring(0, 40))..."
}
catch {
    Write-Host "ERROR: $($_.ErrorDetails.Message)" -ForegroundColor Red
}
