/* Just In Case — sections, guided prompts, readiness scoring. */
const JICModel = (() => {
  'use strict';
  const T = (k, label, type = 'text', ph = '') => ({ k, label, type, ph });

  const SECTIONS = [
    { id: 'people', icon: '☎', title: 'People to call first', weight: 14, noun: 'person',
      blurb: 'The humans who need to know, and who will know what to do. Put the most important first.',
      quick: ['Closest family member', 'Best friend', 'Employer / HR contact', 'Attorney', 'Financial advisor', 'Neighbor with a spare key', 'Clergy / community leader'],
      fields: [T('relation', 'Relationship'), T('phone', 'Phone', 'tel'), T('email', 'Email'),
        T('notes', 'What they should know or do', 'area', 'e.g. Knows where the spare key is. Please call my sister next.')] },
    { id: 'health', icon: '✚', title: 'Health & medical', weight: 10, noun: 'item',
      blurb: 'What a paramedic, doctor, or caregiver needs when you cannot speak for yourself.',
      quick: ['Medications & allergies', 'Primary doctor', 'Health insurance card', 'Advance directive / living will', 'Organ donor preference', 'Chronic conditions'],
      fields: [T('provider', 'Doctor / plan / detail'), T('phone', 'Phone', 'tel'), T('ident', 'Member or policy ID', 'secret'),
        T('notes', 'Details', 'area', 'Dosages, allergies, where the paperwork is…')] },
    { id: 'money', icon: '¤', title: 'Money & accounts', weight: 14, noun: 'account',
      blurb: 'Where the money is. You do not need passwords here, only enough for someone to find and claim things.',
      quick: ['Checking account', 'Savings account', 'Credit card', 'Retirement account (401k / IRA)', 'Brokerage account', 'Mortgage / loan', 'Cryptocurrency', 'Cash or safe'],
      fields: [T('institution', 'Institution'), T('number', 'Account number (optional)', 'secret'),
        T('where', 'Where statements or logins are kept'), T('notes', 'Notes', 'area', 'Beneficiary, joint owner, quirks…')] },
    { id: 'insurance', icon: '☂', title: 'Insurance & benefits', weight: 10, noun: 'policy',
      blurb: 'Policies that pay out, and benefits your people may be entitled to.',
      quick: ['Life insurance', 'Home / renters insurance', 'Auto insurance', 'Disability insurance', 'Employer benefits', 'Pension / Social Security'],
      fields: [T('company', 'Company'), T('policy', 'Policy number', 'secret'), T('phone', 'Agent / claims phone', 'tel'),
        T('notes', 'Coverage and how to claim', 'area')] },
    { id: 'home', icon: '⌂', title: 'Home & bills', weight: 9, noun: 'bill',
      blurb: 'The recurring things that keep the lights on. What is on autopay, and what is not.',
      quick: ['Rent / mortgage', 'Electric', 'Water / sewer', 'Internet & phone', 'Property tax', 'Streaming & subscriptions', 'Car payment'],
      fields: [T('payee', 'Payee'), T('amount', 'Approx. amount & due date'), T('autopay', 'Paid automatically from'),
        T('notes', 'Notes', 'area', 'Account number, how to stop it, who to call…')] },
    { id: 'digital', icon: '⌨', title: 'Digital life', weight: 12, noun: 'account',
      blurb: 'Email, phones, cloud, and the two-factor codes that guard them. This is what usually gets people stuck.',
      quick: ['Password manager', 'Primary email', 'Phone unlock', 'Cloud photos & files', 'Social media', 'Authenticator app / 2FA', 'Domain or website', 'Cryptocurrency wallet'],
      fields: [T('service', 'Service'), T('username', 'Username or email'), T('secret', 'Password or recovery code (optional)', 'secret'),
        T('notes', '2FA, recovery email, what to do with it', 'area', 'e.g. Memorialize on Facebook; archive photos to a drive.')] },
    { id: 'legal', icon: '⚖', title: 'Legal & documents', weight: 12, noun: 'document',
      blurb: 'The originals, and exactly where to find them.',
      quick: ['Will', 'Power of attorney', 'Healthcare proxy', 'Trust', 'Birth / marriage certificates', 'Passport', 'Safe deposit box', 'Vehicle titles', 'Deed to property'],
      fields: [T('what', 'Document'), T('location', 'Where the original is'), T('contact', 'Attorney or executor'),
        T('notes', 'Notes', 'area', 'Where the key is, combination hints, copies held by…')] },
    { id: 'dependents', icon: '❤', title: 'Dependents & pets', weight: 7, noun: 'dependent',
      blurb: 'Anyone or anything that relies on you day to day.',
      quick: ['Pet', 'Child or dependent', 'Aging parent', 'Plants, livestock, or a business'],
      fields: [T('name', 'Name'), T('contact', 'Who should step in'), T('vet', 'Vet, school, or care provider'),
        T('notes', 'Care instructions', 'area', 'Feeding, meds, routines, what they are afraid of…')] },
    { id: 'wishes', icon: '✎', title: 'Wishes', weight: 6, noun: 'wish',
      blurb: 'What you would want, so no one has to guess while grieving.',
      quick: ['Funeral or memorial', 'Burial or cremation', 'Sentimental items: who gets what', 'Charities I care about', 'Things I want people to know'],
      fields: [T('summary', 'In a sentence'), T('notes', 'In detail', 'area')] },
    { id: 'letters', icon: '✉', title: 'Letters', weight: 6, noun: 'letter',
      blurb: 'Optional, and often the part people treasure most.',
      quick: ['To my partner', 'To my children', 'To a close friend', 'To whoever opens this'],
      fields: [T('to', 'To'), T('message', 'Message', 'area')] },
  ];

  const ACTIONS = [
    { id: 'sealed', weight: 10, title: 'Make a sealed copy', why: 'A single file that opens with no internet, no account, decades from now.', go: '#/settings' },
    { id: 'split', weight: 10, title: 'Share the key', why: 'Split the passphrase so a few trusted people together can open it, and none alone.', go: '#/share' },
  ];
  const SECTION_TOTAL = SECTIONS.reduce((a, s) => a + s.weight, 0);
  const scale = 80 / SECTION_TOTAL;

  const emptyVault = (owner = '') => ({
    v: 1, owner, created: Date.now(), updated: Date.now(), reviewed: Date.now(),
    sections: Object.fromEntries(SECTIONS.map((s) => [s.id, []])), na: {}, flags: {},
  });

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const newEntry = (title = '') => ({ id: uid(), title, f: {}, at: Date.now() });

  const filled = (e) => !!(e.title.trim() || Object.values(e.f).some((v) => String(v).trim()));
  const sectionDone = (v, s) => !!v.na[s.id] || v.sections[s.id].some(filled);

  /** 0..100 readiness. Sections carry 80 points, the two "close the loop" actions 10 each. */
  const readiness = (v) => {
    let pts = 0;
    for (const s of SECTIONS) if (sectionDone(v, s)) pts += s.weight * scale;
    for (const a of ACTIONS) if (v.flags[a.id]) pts += a.weight;
    return Math.min(100, Math.round(pts));
  };

  /** Highest-value thing left to do. */
  const nextStep = (v) => {
    const open = SECTIONS.filter((s) => !sectionDone(v, s)).sort((a, b) => b.weight - a.weight);
    if (open.length) return { kind: 'section', section: open[0] };
    const act = ACTIONS.find((a) => !v.flags[a.id]);
    if (act) return { kind: 'action', action: act };
    return null;
  };

  const daysSince = (t, now = Date.now()) => Math.floor((now - t) / 86400000);

  return { SECTIONS, ACTIONS, emptyVault, newEntry, filled, sectionDone, readiness, nextStep, daysSince, uid };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = JICModel;
