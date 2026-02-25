function Invoke-Sql($query) {
    $body = @{ query = $query } | ConvertTo-Json -Depth 5
    try {
        $r = Invoke-RestMethod `
            -Method POST `
            -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/database/query" `
            -Headers @{ "Authorization" = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748"; "Content-Type" = "application/json" } `
            -Body $body `
            -ErrorAction Stop
        $r | ConvertTo-Json -Depth 5
    }
    catch {
        $msg = $_.ErrorDetails.Message
        Write-Host "ERROR: $msg" -ForegroundColor Red
    }
}

Invoke-Sql "SELECT column_name FROM information_schema.columns WHERE table_name='courses';"
