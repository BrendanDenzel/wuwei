/* Public settings only. Everything in this file is visible to every visitor.
   Never put passwords, private API keys or server secrets here. */
window.WUWEI = {
  // Address of your Cloudflare backend (see backend/SETUP.md), no slash at the end. Leave empty until it is set up.
  apiBase: 'https://wuwei-api.chiu-295.workers.dev',

  // Replace with your real address (also update sitemap.xml, robots.txt and the canonical links)
  siteUrl: 'https://brendandenzel.github.io/wuwei/',

  // Contact form. Web3Forms: endpoint 'https://api.web3forms.com/submit' plus its public access key.
  // Formspree: endpoint 'https://formspree.io/f/yourformid' and leave formAccessKey empty.
  formEndpoint: 'https://api.web3forms.com/submit',
  formAccessKey: '7fc5cf1a-642c-4afa-80c2-4b48945b608c',

  // Trial unlock. This is the SHA-256 of the code FAMILY. It is visible to anyone who
  // views the source, so treat it as a trial only. For real payments, set unlockEndpoint.
  unlockHash: '0c0a9c87f940fd2515de33cd4f067210555049dc69ded4eaa40b8dff3dc60bf5',

  // Server check for paid codes. The page POSTs {"code":"..."} and expects {"ok":true}.
  // Example: a Cloudflare Worker or Supabase Edge Function that holds the real codes.
  unlockEndpoint: '',

  // Optional anonymous statistics. Both load only after the visitor accepts cookies.
  analyticsSrc: '',      // script URL from your analytics provider
  analyticsDomain: '',   // for providers that need a domain attribute
  statsEndpoint: ''      // URL that receives quiz completion events (e.g. a Supabase function)
};
