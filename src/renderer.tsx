import { jsxRenderer } from 'hono/jsx-renderer';

export const renderer = jsxRenderer(({ children }) => {
  return (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>A-Serve - Professional Home Repair Services</title>
        <meta name="description" content="A-Serve connects you with licensed, insured professionals for plumbing, electrical, HVAC, and handyman services. Book on-demand repairs with transparent pricing and 30-day warranty." />
        
        {/* Tailwind CSS */}
        <script src="https://cdn.tailwindcss.com"></script>
        
        {/* Font Awesome Icons */}
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet" />
        
        {/* Custom CSS */}
        <link href="/static/style.css" rel="stylesheet" />
        
        {/* Favicon */}
        <link rel="icon" href="/favicon.ico" type="image/x-icon" />
        
        {/* Tailwind Config */}
        <script dangerouslySetInnerHTML={{
          __html: `
            tailwind.config = {
              theme: {
                extend: {
                  colors: {
                    'brand-blue': '#2563eb',
                    'brand-charcoal': '#374151',
                    'trust-blue': '#1e40af',
                    'success-green': '#059669'
                  }
                }
              }
            }
          `
        }}></script>
      </head>
      <body class="bg-gray-50 font-sans">
        {children}
        
        {/* External Libraries */}
        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/dayjs@1.11.10/dayjs.min.js"></script>
        
        {/* Stripe.js for payments */}
        <script src="https://js.stripe.com/v3/"></script>
        
        {/* Custom JavaScript */}
        <script src="/static/app.js"></script>
        <script src="/static/fast-booking-simple.js"></script>
      </body>
    </html>
  );
});
