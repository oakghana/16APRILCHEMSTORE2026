import { createClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: inspectionId } = await params
    const supabase = await createClient();
    const { data: authUser } = await supabase.auth.getUser();

    if (!authUser?.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get the storekeeper's profile to verify role
    const { data: userProfile } = await supabase
      .from('user_profiles')
      .select('role')
      .eq('user_id', authUser.user.id)
      .single();

    if (!userProfile || userProfile.role !== 'storekeeper') {
      return NextResponse.json(
        { error: 'Only storekeepers can add chemical rates' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { batchId, inspectionId: bodyInspectionId, rates } = body;

    // Verify inspection exists and is fully confirmed
    const { data: inspection } = await supabase
      .from('batch_inspections')
      .select(`
        id,
        batch_id,
        quality_team_confirmed,
        research_team_confirmed,
        production_team_confirmed,
        transport_team_confirmed,
        confirmed_at
      `)
      .eq('id', inspectionId)
      .single();

    if (!inspection) {
      return NextResponse.json(
        { error: 'Inspection not found' },
        { status: 404 }
      );
    }

    // Check if all departments have confirmed
    const allConfirmed =
      inspection.quality_team_confirmed &&
      inspection.research_team_confirmed &&
      inspection.production_team_confirmed &&
      inspection.transport_team_confirmed;

    if (!allConfirmed) {
      return NextResponse.json(
        { error: 'All departments must confirm the inspection before rates can be added' },
        { status: 400 }
      );
    }

    // Check if rates already exist for this batch
    const { data: existingRates } = await supabase
      .from('preparation_rates')
      .select('id')
      .eq('batch_id', inspection.batch_id)
      .single();

    let result;

    if (existingRates) {
      // Update existing rates
      result = await supabase
        .from('preparation_rates')
        .update({
          preparation_rate: rates.preparation_rate,
          dilution_ratio: rates.dilution_ratio,
          concentration_percentage: rates.concentration_percentage,
          application_method: rates.application_method || null,
          storage_conditions: rates.storage_conditions || null,
          shelf_life_months: rates.shelf_life_months ? parseInt(rates.shelf_life_months) : null,
          safety_notes: rates.safety_notes || null,
          storekeeper_rate_added_at: new Date().toISOString(),
          storekeeper_rate_added_by: authUser.user.id,
          updated_at: new Date().toISOString(),
        })
        .eq('batch_id', inspection.batch_id)
        .select();
    } else {
      // Create new rates
      result = await supabase
        .from('preparation_rates')
        .insert({
          batch_id: inspection.batch_id,
          preparation_rate: rates.preparation_rate,
          dilution_ratio: rates.dilution_ratio,
          concentration_percentage: rates.concentration_percentage,
          application_method: rates.application_method || null,
          storage_conditions: rates.storage_conditions || null,
          shelf_life_months: rates.shelf_life_months ? parseInt(rates.shelf_life_months) : null,
          safety_notes: rates.safety_notes || null,
          storekeeper_rate_added_at: new Date().toISOString(),
          storekeeper_rate_added_by: authUser.user.id,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select();
    }

    if (result.error) {
      console.error('[v0] Error saving rates:', result.error);
      return NextResponse.json(
        { error: 'Failed to save chemical rates' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Chemical rates saved successfully',
      data: result.data?.[0],
    });
  } catch (error) {
    console.error('[v0] API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
