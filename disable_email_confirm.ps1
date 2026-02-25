$body = @{
    mailer_autoconfirm = $true
    sms_autoconfirm = $true
} | ConvertTo-Json

try {
    $r = Invoke-RestMethod `
        -Method PATCH `
        -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/config/auth" `
        -Headers @{ "Authorization" = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748"; "Content-Type" = "application/json" } `
        -Body $body
    Write-Host "Email confirmation disabled!" -ForegroundColor Green
    $r | ConvertTo-Json
} catch {
    Write-Host "Error: $($_.ErrorDetails.Message)" -ForegroundColor Red
}
