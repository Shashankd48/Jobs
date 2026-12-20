/**
 * Generates 1-click pre-filtered search URLs for Indian and Remote portals
 * (LinkedIn, Naukri, Indeed, Instahyre, Hirist, Wellfound) so Shashank can
 * sweep portals manually in 5 minutes/day without anti-bot scraping issues.
 */
export function getPortalLinks() {
  return [
    {
      portal: 'LinkedIn Jobs',
      focus: 'Remote • Last 24h • Node.js / NestJS',
      cv: 'CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf',
      url: 'https://www.linkedin.com/jobs/search/?keywords=(%22Node.js%22%20OR%20%22NestJS%22)%20AND%20(%22Backend%22%20OR%20%22TypeScript%22)&location=India&f_WT=2&f_TPR=r86400&sortBy=DD',
    },
    {
      portal: 'LinkedIn Jobs',
      focus: 'Remote • Last 24h • Tech Lead / Senior Backend',
      cv: 'CV_Shashank_Dubey_Backend_Technical_Lead.pdf',
      url: 'https://www.linkedin.com/jobs/search/?keywords=(%22Backend%20Lead%22%20OR%20%22Tech%20Lead%22%20OR%20%22Senior%20Backend%22)%20AND%20%22Node.js%22&location=India&f_WT=2&f_TPR=r86400&sortBy=DD',
    },
    {
      portal: 'Naukri.com',
      focus: 'Work From Home • Node.js + NestJS (6+ yrs)',
      cv: 'CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf',
      url: 'https://www.naukri.com/nodejs-nestjs-jobs?experience=6&wfhType=2',
    },
    {
      portal: 'Naukri.com',
      focus: 'Senior Backend / Tech Lead • Serving Notice / Remote',
      cv: 'CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf',
      url: 'https://www.naukri.com/senior-backend-engineer-nodejs-jobs?experience=6&wfhType=2',
    },
    {
      portal: 'Indeed India',
      focus: 'Remote • Last 3 days • Senior Node.js / NestJS',
      cv: 'CV_Shashank_Dubey_Senior_NodeJS_Engineer.pdf',
      url: 'https://in.indeed.com/jobs?q=Node.js+OR+NestJS+Backend&l=Remote&fromage=3&sort=date',
    },
    {
      portal: 'Hirist.tech',
      focus: 'Backend / NestJS / Node.js (India Tech)',
      cv: 'CV_Shashank_Dubey_NestJS_Developer.pdf',
      url: 'https://www.hirist.tech/k/nodejs-nestjs-jobs',
    },
    {
      portal: 'Instahyre',
      focus: 'High-Response Product Startups (Backend)',
      cv: 'CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf',
      url: 'https://www.instahyre.com/search-jobs/',
    },
    {
      portal: 'Wellfound',
      focus: 'Remote Startups (Node.js / TypeScript / Full-Stack)',
      cv: 'CV_Shashank_Dubey_Senior_Full_Stack_Engineer.pdf',
      url: 'https://wellfound.com/role/r/backend-engineer',
    },
  ];
}
