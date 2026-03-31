#!/usr/bin/env python3
"""
Store Receipt Simulation and Error Detection Script
Tests the receipt system with various scenarios and identifies errors
"""

import os
import sys
from datetime import datetime, timedelta
import json

# Initialize Supabase client
try:
    from supabase import create_client, Client
    
    supabase_url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    supabase_key = os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    
    if not supabase_url or not supabase_key:
        print("[ERROR] Missing Supabase credentials")
        sys.exit(1)
    
    supabase: Client = create_client(supabase_url, supabase_key)
    print("[✓] Connected to Supabase")
except Exception as e:
    print(f"[ERROR] Failed to connect to Supabase: {e}")
    sys.exit(1)

# Test counters
tests_passed = 0
tests_failed = 0
errors_found = []

def test_case(name):
    """Decorator for test cases"""
    def decorator(func):
        def wrapper():
            global tests_passed, tests_failed
            try:
                print(f"\n[TEST] {name}")
                result = func()
                if result:
                    print(f"[✓] PASSED: {name}")
                    tests_passed += 1
                else:
                    print(f"[✗] FAILED: {name}")
                    tests_failed += 1
            except Exception as e:
                print(f"[✗] ERROR in {name}: {str(e)}")
                errors_found.append({"test": name, "error": str(e)})
                tests_failed += 1
        return wrapper
    return decorator

@test_case("Verify Supabase Connection")
def test_supabase_connection():
    """Test that Supabase is properly connected"""
    try:
        response = supabase.table("qcc_locations").select("*").limit(1).execute()
        print(f"  [DEBUG] Found {len(response.data)} locations")
        return True
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Fetch Head Office Location")
def test_fetch_head_office():
    """Test fetching Head Office location"""
    try:
        response = supabase.table("qcc_locations").select("*").eq("type", "Head Office").execute()
        locations = response.data
        print(f"  [DEBUG] Found {len(locations)} Head Office locations")
        if locations:
            print(f"  [DEBUG] Head Office ID: {locations[0]['id']}, Name: {locations[0]['name']}")
            return True
        else:
            print("  [ERROR] No Head Office location found!")
            errors_found.append("No Head Office location exists in database")
            return False
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Fetch Available Chemicals")
def test_fetch_chemicals():
    """Test fetching available chemicals"""
    try:
        response = supabase.table("chemicals").select("*").limit(5).execute()
        chemicals = response.data
        print(f"  [DEBUG] Found {len(chemicals)} chemicals")
        if chemicals:
            for chem in chemicals[:3]:
                print(f"  [DEBUG]   - {chem['name']} (ID: {chem['id']})")
            return True
        else:
            print("  [ERROR] No chemicals found!")
            errors_found.append("No chemicals exist in database")
            return False
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Fetch Suppliers")
def test_fetch_suppliers():
    """Test fetching available suppliers"""
    try:
        response = supabase.table("suppliers").select("*").limit(5).execute()
        suppliers = response.data
        print(f"  [DEBUG] Found {len(suppliers)} suppliers")
        if suppliers:
            for supplier in suppliers[:3]:
                print(f"  [DEBUG]   - {supplier['name']} (ID: {supplier['id']})")
            return True
        else:
            print("  [ERROR] No suppliers found!")
            errors_found.append("No suppliers exist in database")
            return False
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Fetch Storekeeper User")
def test_fetch_storekeeper():
    """Test fetching a storekeeper user"""
    try:
        response = supabase.table("users").select("*").eq("role", "storekeeper").limit(1).execute()
        users = response.data
        print(f"  [DEBUG] Found {len(users)} storekeeper users")
        if users:
            user = users[0]
            print(f"  [DEBUG]   - {user.get('name', 'N/A')} (ID: {user['id']})")
            return True
        else:
            print("  [ERROR] No storekeeper users found!")
            errors_found.append("No storekeeper users exist in database")
            return False
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Create Test Receipt Voucher")
def test_create_receipt():
    """Test creating a store receipt voucher"""
    try:
        # Get Head Office location
        loc_response = supabase.table("qcc_locations").select("id").eq("type", "Head Office").execute()
        location_id = loc_response.data[0]["id"] if loc_response.data else None
        
        if not location_id:
            print("  [ERROR] No Head Office location available")
            return False
        
        # Get a storekeeper
        user_response = supabase.table("users").select("id").eq("role", "storekeeper").limit(1).execute()
        storekeeper_id = user_response.data[0]["id"] if user_response.data else None
        
        if not storekeeper_id:
            print("  [ERROR] No storekeeper user available")
            return False
        
        # Get a supplier
        supplier_response = supabase.table("suppliers").select("id").limit(1).execute()
        supplier_id = supplier_response.data[0]["id"] if supplier_response.data else None
        
        if not supplier_id:
            print("  [ERROR] No supplier available")
            return False
        
        # Create receipt
        receipt_data = {
            "voucher_number": f"REC-{datetime.now().strftime('%Y%m%d%H%M%S')}",
            "voucher_date": datetime.now().isoformat(),
            "from_source": f"Supplier ID {supplier_id}",
            "storekeeper_id": storekeeper_id,
            "location_id": location_id,
            "storekeeper_signature": "Test Signature",
            "status": "draft",
            "notes": "Simulation test receipt",
            "total_amount_cedis": 0,
            "total_amount_pesewas": 0
        }
        
        response = supabase.table("store_receipt_vouchers").insert(receipt_data).execute()
        
        if response.data:
            receipt = response.data[0]
            print(f"  [✓] Created receipt: {receipt['id']}")
            print(f"  [DEBUG] Voucher Number: {receipt['voucher_number']}")
            print(f"  [DEBUG] Location ID: {receipt.get('location_id')}")
            
            # Store for later tests
            global test_receipt_id
            test_receipt_id = receipt["id"]
            return True
        else:
            print(f"  [ERROR] Failed to create receipt: {response}")
            return False
            
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Add Items to Receipt")
def test_add_receipt_items():
    """Test adding items to a receipt"""
    try:
        if not globals().get("test_receipt_id"):
            print("  [ERROR] No receipt ID from previous test")
            return False
        
        # Get chemicals
        chem_response = supabase.table("chemicals").select("id, name, unit_of_measure").limit(3).execute()
        chemicals = chem_response.data
        
        if not chemicals:
            print("  [ERROR] No chemicals available")
            return False
        
        items = []
        total_amount = 0
        
        for idx, chem in enumerate(chemicals):
            quantity = (idx + 1) * 10
            rate = (idx + 1) * 100
            amount = quantity * rate
            total_amount += amount
            
            item = {
                "voucher_id": test_receipt_id,
                "ledger_folio": f"FOLIO-{idx}",
                "quantity": quantity,
                "description": chem["name"],
                "unit_of_measure": chem.get("unit_of_measure", "Liter"),
                "rate": rate,
                "amount_cedis": amount,
                "amount_pesewas": amount * 100,
                "credit_to_head": "Head",
                "credit_to_item": "Item"
            }
            items.append(item)
        
        response = supabase.table("store_receipt_voucher_items").insert(items).execute()
        
        if response.data:
            print(f"  [✓] Added {len(response.data)} items to receipt")
            
            # Update receipt total
            update_response = supabase.table("store_receipt_vouchers").update({
                "total_amount_cedis": total_amount,
                "total_amount_pesewas": total_amount * 100
            }).eq("id", test_receipt_id).execute()
            
            print(f"  [DEBUG] Updated total: GH₵ {total_amount}")
            return True
        else:
            print(f"  [ERROR] Failed to add items: {response}")
            return False
            
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Verify Receipt Data Integrity")
def test_receipt_integrity():
    """Test that receipt data is correctly stored"""
    try:
        if not globals().get("test_receipt_id"):
            print("  [ERROR] No receipt ID from previous test")
            return False
        
        # Fetch receipt with items
        receipt_response = supabase.table("store_receipt_vouchers").select("*").eq("id", test_receipt_id).execute()
        
        if not receipt_response.data:
            print("  [ERROR] Receipt not found")
            return False
        
        receipt = receipt_response.data[0]
        print(f"  [DEBUG] Receipt Status: {receipt.get('status')}")
        print(f"  [DEBUG] Location ID: {receipt.get('location_id')}")
        print(f"  [DEBUG] Total Amount: {receipt.get('total_amount_cedis')}")
        
        # Check if location_id is set
        if not receipt.get("location_id"):
            errors_found.append("Receipt missing location_id - this is the CRITICAL BUG")
            print("  [✗] CRITICAL: Receipt has no location_id!")
            return False
        
        # Fetch items
        items_response = supabase.table("store_receipt_voucher_items").select("*").eq("voucher_id", test_receipt_id).execute()
        print(f"  [DEBUG] Receipt has {len(items_response.data)} items")
        
        return True
        
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

@test_case("Validate Form Field Mappings")
def test_field_mappings():
    """Test that form fields map correctly to database columns"""
    try:
        # Check if store_receipt_vouchers table has location_id column
        response = supabase.table("store_receipt_vouchers").select("*").limit(1).execute()
        
        if response.data:
            receipt = response.data[0]
            keys = receipt.keys()
            
            required_fields = [
                "id", "voucher_number", "voucher_date", "from_source", 
                "storekeeper_id", "location_id", "storekeeper_signature",
                "status", "total_amount_cedis"
            ]
            
            missing_fields = [f for f in required_fields if f not in keys]
            
            if missing_fields:
                print(f"  [ERROR] Missing database columns: {missing_fields}")
                errors_found.append(f"Missing columns in store_receipt_vouchers: {missing_fields}")
                return False
            
            print(f"  [✓] All required fields present in database")
            return True
        else:
            print("  [DEBUG] No existing receipts to validate schema")
            return True
            
    except Exception as e:
        print(f"  [ERROR] {e}")
        return False

# Run all tests
if __name__ == "__main__":
    print("=" * 70)
    print("STORE RECEIPT SIMULATION AND ERROR DETECTION")
    print("=" * 70)
    
    test_supabase_connection()
    test_fetch_head_office()
    test_fetch_chemicals()
    test_fetch_suppliers()
    test_fetch_storekeeper()
    test_create_receipt()
    test_add_receipt_items()
    test_receipt_integrity()
    test_field_mappings()
    
    print("\n" + "=" * 70)
    print(f"RESULTS: {tests_passed} PASSED, {tests_failed} FAILED")
    print("=" * 70)
    
    if errors_found:
        print("\nERRORS FOUND:")
        for idx, error in enumerate(errors_found, 1):
            if isinstance(error, dict):
                print(f"{idx}. {error['test']}: {error['error']}")
            else:
                print(f"{idx}. {error}")
    
    print("\n" + "=" * 70)
    sys.exit(0 if tests_failed == 0 else 1)
