import dotenv from 'dotenv';
dotenv.config();

import app from './app';

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`\n🚀 GradeGuard API running on http://localhost:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`   Supabase:    ${process.env.SUPABASE_URL ? '✅ Connected' : '❌ Missing SUPABASE_URL'}`);
    console.log(`   OpenAI:      ${process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('placeholder') ? '✅ Connected' : '⚠️  Not configured (viva disabled)'}\n`);
});
