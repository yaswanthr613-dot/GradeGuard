const emails = ['testuser@gradeguard.dev', 'yaswanthr613@gmail.com', 'jaswanthr327@gmail.com'];
const emailList = emails.map(e => `'${e}'`).join(', ');

async function clearSupabaseUsers() {
    const res = await fetch('https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/database/query', {
        method: 'POST',
        headers: {
            'Authorization': 'Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ query: `DELETE FROM auth.users WHERE email IN (${emailList})` })
    });
    const d = await res.json();
    console.log('Supabase cleanup:', res.status, JSON.stringify(d));
    console.log('Done! You can now sign up at http://localhost:3000/register');
}

clearSupabaseUsers().catch(console.error);
