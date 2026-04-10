const { createClient } = require('@supabase/supabase-js')
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const supabase = createClient(url, key)

;(async () => {
  try {
    const { data, error } = await supabase
      .from('chemical_requisitions')
      .select('id,requisition_number,requested_by,status,requisition_items(id,chemical_id,quantity_figures,quantity_words,works_order_no,chemical:chemical_id(id,name,measurement_unit))')
      .eq('requisition_number', 'QCC-REQ-00001')
      .maybeSingle()
    console.log(JSON.stringify({ data, error }, null, 2))
  } catch (err) {
    console.error(err)
    process.exit(1)
  }
})()
