const { createClient } = require('@supabase/supabase-js');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing Supabase env vars');
  process.exit(1);
}
const supabase = createClient(url, key);
(async () => {
  try {
    const { data, error } = await supabase
      .from('information_schema.check_constraints')
      .select('constraint_name, check_clause')
      .eq('constraint_name', 'staff_issuances_status_check');
    console.log('error', JSON.stringify(error, null, 2));
    console.log('data', JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('exception', err);
    process.exit(1);
  }
})();
