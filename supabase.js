// Mashati SMS — Supabase Client
// Ondoa 'export' mwanzoni
const supabaseUrl = 'https://ihxytwhzldibexocxaqo.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImloeHl0d2h6bGRpYmV4b2N4YXFvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MTk5NTAsImV4cCI6MjA4OTM5NTk1MH0.YGC8tWWJR3EVoeJPTlNnnoRzrkY-lQRBCX9tdU-BZ9w';

// Tengeneza supabase variable bila 'const' au 'let' mwanzoni 
// ili iwe global, au itumie hivi:
window.supabase = supabase.createClient(supabaseUrl, supabaseKey);