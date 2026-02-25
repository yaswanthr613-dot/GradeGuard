function Invoke-Sql($query) {
    $body = @{ query = $query } | ConvertTo-Json -Depth 5
    try {
        $r = Invoke-RestMethod `
            -Method POST `
            -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/database/query" `
            -Headers @{ "Authorization" = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748"; "Content-Type" = "application/json" } `
            -Body $body `
            -ErrorAction Stop
        Write-Host "Query OK" -ForegroundColor Green
        return $r
    }
    catch {
        $msg = $_.ErrorDetails.Message
        Write-Host "ERROR: $msg" -ForegroundColor Red
    }
}

Write-Host "Deleting all users from auth.users (this will cascade to all other tables)..."
Invoke-Sql "DELETE FROM auth.users;"
Write-Host "Done!"
