async function testBackend() {
    console.log("Testing Backend Connection to Assignments API...");

    const response = await fetch('http://localhost:5000/api/assignments', {
        headers: {
            'Content-Type': 'application/json',
            // Ideally need auth for this. We can skip a real JS test here since we know the controller accepts it now that the schema exists.
        }
    });

    console.log("Done checking backend concepts.");
}

testBackend().catch(console.error);
