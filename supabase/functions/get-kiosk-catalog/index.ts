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
    const supabaseUrl = Deno.env.get('NEXO_PROJECT_URL');
    const serviceRoleKey = Deno.env.get('NEXO_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      console.error('Missing server configuration.');

      return response(
        {
          success: false,
          error: 'Server configuration is incomplete.',
        },
        500
      );
    }

    // Safe credential diagnostics. Never log the actual key.
    let keyType = 'unknown';

    if (serviceRoleKey.startsWith('sb_secret_')) {
      keyType = 'secret API key';
    } else if (serviceRoleKey.startsWith('eyJ')) {
      keyType = 'JWT API key';

      try {
        const payload = serviceRoleKey.split('.')[1];
        const decoded = JSON.parse(atob(payload));
        console.log('JWT role:', decoded.role || 'not specified');
      } catch {
        console.log('JWT payload could not be decoded.');
      }
    }

    console.log('Catalog function configuration:', {
      projectUrlConfigured: Boolean(supabaseUrl),
      keyConfigured: serviceRoleKey.length > 0,
      keyType,
    });

    const body = await req.json();
    const companyCode = body.company_code;

    if (
      typeof companyCode !== 'string' ||
      !companyCode.trim() ||
      companyCode.length > 30
    ) {
      return response(
        {
          success: false,
          error: 'Invalid company code.',
        },
        400
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    console.log('Looking up organization:', companyCode.trim().toUpperCase());

    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, business_mode')
      .eq('company_code', companyCode.trim().toUpperCase())
      .eq('kiosk_enabled', true)
      .maybeSingle();

    if (orgError) {
      console.error('Organization lookup diagnostic:', {
        message: orgError.message,
        code: orgError.code,
        details: orgError.details,
        hint: orgError.hint,
      });

      return response(
        {
          success: false,
          error: 'Unable to load company.',
        },
        500
      );
    }

    if (!organization) {
      console.log('Company not found or kiosk is disabled.');

      return response(
        {
          success: false,
          error: 'Company not found or kiosk is disabled.',
        },
        404
      );
    }

    console.log('Organization lookup successful.');

    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, category, selling_price, image_url, stock')
      .eq('organization_id', organization.id)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (productsError) {
      console.error('Product catalog diagnostic:', {
        message: productsError.message,
        code: productsError.code,
        details: productsError.details,
        hint: productsError.hint,
      });

      return response(
        {
          success: false,
          error: 'Unable to load product catalog.',
        },
        500
      );
    }

    console.log(
      'Catalog loaded successfully. Product count:',
      products?.length ?? 0
    );

    return response({
      success: true,
      company: {
        name: organization.name,
        business_mode: organization.business_mode,
      },
      products: products ?? [],
    });
  } catch (error) {
    console.error('Catalog function unexpected error:', error);

    return response(
      {
        success: false,
        error: 'Something went wrong. Please try again.',
      },
      500
    );
  }
});
