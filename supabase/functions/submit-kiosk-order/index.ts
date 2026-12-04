import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return response({ success: false, error: 'Method not allowed.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return response(
        {
          success: false,
          error: 'Server configuration is incomplete.',
        },
        500
      );
    }

    const body = await req.json();

    const {
      company_code,
      items,
      customer_name,
      customer_contact,
      payment_method,
      notes,
    } = body;

    if (
      typeof company_code !== 'string' ||
      !company_code.trim() ||
      company_code.length > 30
    ) {
      return response({ success: false, error: 'Invalid company code.' }, 400);
    }

    if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
      return response({ success: false, error: 'Invalid order items.' }, 400);
    }

    const allowedPayments = [
      'Cash',
      'GCash',
      'Maya',
      'QR Ph',
      'Bank Transfer',
      'Card',
    ];

    if (!allowedPayments.includes(payment_method)) {
      return response(
        { success: false, error: 'Invalid payment method.' },
        400
      );
    }

    const seen = new Set<string>();

    for (const item of items) {
      if (
        typeof item.product_id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          item.product_id
        ) ||
        typeof item.quantity !== 'number' ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 1000
      ) {
        return response(
          { success: false, error: 'Invalid product or quantity.' },
          400
        );
      }

      if (seen.has(item.product_id)) {
        return response(
          { success: false, error: 'Duplicate products are not allowed.' },
          400
        );
      }

      seen.add(item.product_id);
    }

    if (
      customer_name != null &&
      (typeof customer_name !== 'string' || customer_name.length > 100)
    ) {
      return response({ success: false, error: 'Invalid customer name.' }, 400);
    }

    if (
      customer_contact != null &&
      (typeof customer_contact !== 'string' || customer_contact.length > 40)
    ) {
      return response(
        { success: false, error: 'Invalid contact number.' },
        400
      );
    }

    if (notes != null && (typeof notes !== 'string' || notes.length > 500)) {
      return response({ success: false, error: 'Notes are too long.' }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data, error } = await supabase.rpc('submit_kiosk_order', {
      p_company_code: company_code.trim(),
      p_items: items,
      p_customer_name: customer_name?.trim() || null,
      p_customer_contact: customer_contact?.trim() || null,
      p_payment_method: payment_method,
      p_notes: notes?.trim() || null,
    });

    if (error) {
      console.error('Kiosk order submission failed:', error.message);

      return response(
        {
          success: false,
          error:
            'Unable to submit your order. Please check your order and try again.',
        },
        400
      );
    }

    return response(data);
  } catch (error) {
    console.error('Kiosk function error:', error);

    return response(
      {
        success: false,
        error: 'Something went wrong. Please try again.',
      },
      500
    );
  }
});
