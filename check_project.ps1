try {
    $r = Invoke-RestMethod `
        -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc" `
        -Headers @{ Authorization = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748" }
    Write-Host "Status: $($r.status)"
    $r | ConvertTo-Json
}
catch {
    Write-Host "Error: $($_.ErrorDetails.Message)"
}
