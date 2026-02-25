function Invoke-Sql($query) {
    $body = @{ query = $query } | ConvertTo-Json -Depth 5
    try {
        $r = Invoke-RestMethod `
            -Method POST `
            -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/database/query" `
            -Headers @{ "Authorization" = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748"; "Content-Type" = "application/json" } `
            -Body $body `
            -ErrorAction Stop
        return $r
    }
    catch {
        $msg = $_.ErrorDetails.Message
        Write-Host "ERROR: $msg" -ForegroundColor Red
    }
}

$res = Invoke-Sql "SELECT count(*) FROM auth.users;"
Write-Host "Users count in DB: $(ConvertTo-Json $res -Depth 3)"

$res = Invoke-Sql "SELECT count(*) FROM auth.identities;"
Write-Host "Identities count in DB: $(ConvertTo-Json $res -Depth 3)"

Write-Host "Deleting remaining auth objects..."
Invoke-Sql "DELETE FROM auth.identities;"
Invoke-Sql "DELETE FROM auth.sessions;"
Invoke-Sql "DELETE FROM auth.refresh_tokens;"
Write-Host "Done clearing related tables."
