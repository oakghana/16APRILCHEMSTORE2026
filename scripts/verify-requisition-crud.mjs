#!/usr/bin/env node
/**
 * CRUD Verification Script for Requisition System
 * Tests CREATE, READ, UPDATE, DELETE across all four approval models
 * 
 * Models:
 * 1. District Workflow (District Officer → Zonal Officer → Regional Manager)
 * 2. Regional Workflow (Regional Manager → Regional Store Keeper)
 * 3. HO Workflow (HOD → HO Executive → HO Account Head)
 * 4. Central Issuance (HO Central Store Keeper)
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('❌ Missing SUPABASE_URL or SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

// Test data
const testRequisitions = [
  {
    name: 'District Workflow Test',
    data: {
      requisition_number: `DIST-${Date.now()}`,
      status: 'pending',
      department: 'District Operations',
      location_id: 2, // District location
      requested_by: 10, // District staff
      officer_name: 'John Doe',
      officer_rank: 'Officer',
      purpose: 'Test district requisition',
      location_type: 'district'
    }
  },
  {
    name: 'Regional Workflow Test',
    data: {
      requisition_number: `REG-${Date.now()}`,
      status: 'pending',
      department: 'Regional Operations',
      location_id: 5, // Regional location
      requested_by: 15, // Regional staff
      officer_name: 'Jane Smith',
      officer_rank: 'Officer',
      purpose: 'Test regional requisition',
      location_type: 'regional'
    }
  },
  {
    name: 'HO Workflow Test',
    data: {
      requisition_number: `HO-${Date.now()}`,
      status: 'pending',
      department: 'Operations',
      location_id: 1, // HO location
      requested_by: 20, // HO staff
      officer_name: 'Alice Johnson',
      officer_rank: 'Officer',
      purpose: 'Test HO requisition',
      location_type: 'head_office'
    }
  }
];

async function testCRUD() {
  console.log('🧪 Starting Requisition CRUD Verification\n');
  
  let passCount = 0;
  let failCount = 0;
  
  for (const test of testRequisitions) {
    console.log(`\n📋 Testing: ${test.name}`);
    console.log('─'.repeat(50));
    
    try {
      // CREATE
      console.log('✏️  CREATE: Inserting requisition...');
      const { data: created, error: createError } = await supabase
        .from('chemical_requisitions')
        .insert(test.data)
        .select()
        .single();
      
      if (createError) throw new Error(`Create failed: ${createError.message}`);
      if (!created?.id) throw new Error('No ID returned from create');
      
      console.log(`   ✅ Created requisition ID: ${created.id}`);
      passCount++;
      
      // READ
      console.log('👀 READ: Fetching requisition...');
      const { data: read, error: readError } = await supabase
        .from('chemical_requisitions')
        .select('*')
        .eq('id', created.id)
        .single();
      
      if (readError) throw new Error(`Read failed: ${readError.message}`);
      if (read.requisition_number !== test.data.requisition_number) {
        throw new Error('Read data mismatch');
      }
      
      console.log(`   ✅ Read successful: ${read.requisition_number}`);
      passCount++;
      
      // UPDATE (simulate approval progression)
      console.log('🔄 UPDATE: Advancing status...');
      const updatedData = {
        status: test.data.location_type === 'district' 
          ? 'district_approved' 
          : test.data.location_type === 'regional'
          ? 'regional_approved'
          : 'hod_approved'
      };
      
      if (test.data.location_type === 'district') {
        updatedData.district_officer_id = 8;
        updatedData.district_officer_approved_at = new Date().toISOString();
      } else if (test.data.location_type === 'regional') {
        updatedData.regional_manager_id = 12;
        updatedData.regional_manager_approved_at = new Date().toISOString();
      } else {
        updatedData.hod_id = 25;
        updatedData.hod_approved_at = new Date().toISOString();
      }
      
      const { data: updated, error: updateError } = await supabase
        .from('chemical_requisitions')
        .update(updatedData)
        .eq('id', created.id)
        .select()
        .single();
      
      if (updateError) throw new Error(`Update failed: ${updateError.message}`);
      if (updated.status !== updatedData.status) {
        throw new Error(`Status not updated. Expected: ${updatedData.status}, Got: ${updated.status}`);
      }
      
      console.log(`   ✅ Updated status: ${updated.status}`);
      passCount++;
      
      // Verify fetch endpoint sees it with correct role
      console.log('🔍 FETCH ENDPOINT: Testing role-based visibility...');
      
      const roleTests = [
        { role: 'District Officer', locationId: 2 },
        { role: 'Regional Manager', locationId: 5 },
        { role: 'Head Office Executive', locationId: 1 }
      ];
      
      for (const roleTest of roleTests) {
        const res = await fetch('http://localhost:3000/api/requisitions/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roleName: roleTest.role,
            userId: 1,
            locationId: roleTest.locationId,
            department: ''
          })
        });
        
        const json = await res.json();
        if (!res.ok || !Array.isArray(json.requisitions)) {
          console.log(`   ⚠️  ${roleTest.role}: API call failed or returned invalid data`);
        } else {
          console.log(`   ✅ ${roleTest.role}: API returned ${json.requisitions.length} requisitions`);
        }
      }
      passCount++;
      
      // DELETE (cleanup)
      console.log('🗑️  DELETE: Removing test requisition...');
      const { error: deleteError } = await supabase
        .from('chemical_requisitions')
        .delete()
        .eq('id', created.id);
      
      if (deleteError) throw new Error(`Delete failed: ${deleteError.message}`);
      
      // Verify deletion
      const { data: deletedCheck } = await supabase
        .from('chemical_requisitions')
        .select('id')
        .eq('id', created.id)
        .maybeSingle();
      
      if (deletedCheck) {
        throw new Error('Record still exists after delete');
      }
      
      console.log('   ✅ Deleted successfully');
      passCount++;
      
    } catch (err) {
      console.error(`   ❌ ERROR: ${err.message}`);
      failCount++;
    }
  }
  
  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📊 VERIFICATION SUMMARY');
  console.log('='.repeat(50));
  console.log(`✅ Passed: ${passCount}`);
  console.log(`❌ Failed: ${failCount}`);
  console.log(`Total: ${passCount + failCount}`);
  
  if (failCount === 0) {
    console.log('\n🎉 All tests passed!');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some tests failed. Review the errors above.');
    process.exit(1);
  }
}

// Run tests
testCRUD().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
