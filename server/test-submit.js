import { supabase } from '../src/lib/supabase';

async function testSubmission() {
    console.log("Starting test submission...");

    // 1. Get a student user
    const { data: users, error: userError } = await supabase.auth.admin.listUsers();
    if (userError || !users?.users?.length) {
        console.error("Failed to fetch users or no users found.", userError);
        return;
    }
    const studentId = users.users.find(u => u.email?.includes('student'))?.id || users.users[0].id;
    console.log("Using user ID:", studentId);

    // 2. Get an assignment
    const { data: assignments, error: assignError } = await supabase.from('assignments').select('id').limit(1);
    if (assignError || !assignments?.length) {
        console.error("Failed to fetch assignments.", assignError);
        return;
    }
    const assignmentId = assignments[0].id;
    console.log("Using assignment ID:", assignmentId);

    // 3. Make submission request
    const response = await fetch('http://localhost:5000/api/submissions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            // Ideally need an auth token here, let's just use the server side API directly in this test script if possible.
        },
        body: JSON.stringify({
            assignment_id: assignmentId,
            content: "This is a test submission to trigger Viva generation.",
            time_spent_seconds: 120,
            edit_count: 50,
            paste_count: 0,
            tab_switch_count: 1
        })
    });

    console.log("Response status:", response.status);
    const data = await response.json();
    console.log("Response data:", data);
}

testSubmission().catch(console.error);
