/* eslint-disable */
// Adapted from logic/np/features--follow-ups-and-reminders.js for the new quotations
// page: same DcLogic boilerplate and icon/state handling, new page data only.
// (No design source exists for this new page, so convert-features-pages.js cannot
// generate it; the data below mirrors the follow-ups logic file's shape exactly.)
import { createElement } from "react";
import { DcLogic } from "@/components/site/dc/dc-host";

export class Logic extends DcLogic {
  state = { open: null, ready: !!globalThis.lucide };
  componentDidMount() { if (!globalThis.lucide) this.poll = setInterval(() => { if (globalThis.lucide) { clearInterval(this.poll); this.setState({ ready: true }); } }, 80); }
  componentWillUnmount() { clearInterval(this.poll); }
  icons(names) {
    const L = globalThis.lucide, o = {};
    names.forEach(n => {
      if (!L || !L.icons) { o[n] = null; return; }
      let node = L.icons[n] || L.icons.Circle; if (node[0] === 'svg') node = node[2];
      o[n] = createElement('svg', { width: '100%', height: '100%', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, node.map((c, k) => createElement(c[0], Object.assign({}, c[1], { key: k }))));
    });
    return o;
  }
  FAQ = [
    ["What is quotation software?", "Software that creates, sends and tracks price quotes. In Noxtill, a quotation lists the customer, line items, any discount and the date the price stays valid \u2014 then it is sent as a PDF by email and tracked as draft, sent, expired or accepted."],
    ["How do I send a quotation in Noxtill?", "Create the quotation with the customer, line items and a validity date, then send it. Noxtill emails the quote as a PDF to the customer and marks it sent."],
    ["What happens when a quotation expires?", "A sent quotation past its validity date shows as expired, so nobody acts on an old price. Duplicate it to reissue the same quote with a new validity date."],
    ["Can I duplicate a quotation?", "Yes. Duplicating copies the customer and line items so you can reissue a similar quote quickly. The validity date and terms are not carried over \u2014 set them fresh on the copy."],
    ["What happens when a customer accepts a quotation?", "Convert the accepted quotation into an order. The customer, items and price carry over, and you can raise the invoice from the same order."],
    ["Can I see which quotations are still open?", "Yes. Noxtill tracks every quotation as draft, sent, expired, declined or accepted, and shows a summary of open quotes and quotes accepted this month."],
  ];
  renderVals() {
    const i = this.icons(['ChevronDown', 'ArrowRight', 'ClipboardList', 'Bell', 'BrainCog', 'BadgeCheck', 'CircleAlert', 'CalendarDays', 'Clock', 'CircleCheck', 'Search', 'Plus', 'Ellipsis', 'EllipsisVertical', 'Phone', 'Mail', 'Users', 'FileText', 'Timer', 'User', 'StickyNote', 'Settings', 'MessageSquare', 'Monitor', 'Check', 'Store', 'Briefcase', 'Building2', 'Minus', 'Layers', 'House', 'Workflow', 'Newspaper', 'Blocks', 'ArrowLeft', 'Pencil', 'Play', 'Link', 'Inbox', 'Target', 'UserCheck', 'TrendingUp', 'Globe', 'Instagram', 'UserPlus', 'Kanban', 'BellRing', 'ArrowRightLeft', 'CalendarCheck', 'ChartColumn', 'Sparkles', 'Trophy', 'MapPin', 'History', 'Zap', 'MessageCircle', 'Receipt', 'Filter', 'Gift', 'GitFork', 'ListChecks', 'Maximize2', 'ZoomIn', 'ZoomOut', 'Percent', 'Wrench']);
    const hi = ['#FDE4E1', '#C8392D'], md = ['#FCEBCF', '#9A6410'], lo = ['#EEF1EF', '#2F403B'];
    const t = (tt, c, ty, ic, d, p, pr, o, s) => ({ t: tt, c, ty, ic, d, p, pbg: pr[0], pfg: pr[1], o, s });
    return {
      i,
      desk: [
        { t: 'Draft', n: '3', d: 'Quotations being prepared', ic: i.FileText, bg: '#EEF1EF', fg: '#2F403B' },
        { t: 'Sent', n: '5', d: 'Waiting for a customer reply', ic: i.Mail, bg: '#E4EEFB', fg: '#2B6BD6' },
        { t: 'Expiring soon', n: '2', d: 'Validity date approaching', ic: i.Clock, bg: '#FCEBCF', fg: '#D98A1E' },
        { t: 'Accepted', n: '6', d: 'Ready to become orders', ic: i.CircleCheck, bg: '#E2F1E6', fg: '#118A4D' },
      ],
      tasks: [
        t('Kitchen renovation quote', 'Harper & Co. Builders', 'Email', i.Mail, 'Dec 24, 2026', 'Sent', ['#E4EEFB', '#2B6BD6'], 'Sarah Kelly', 'Awaiting reply'),
        t('Office fit-out quote', 'Riverside Restaurant', 'Email', i.Mail, 'Dec 18, 2026', 'Sent', ['#E4EEFB', '#2B6BD6'], 'Aaron Reed', 'Awaiting reply'),
        t('Annual maintenance quote', 'Bright Home Co', 'Email', i.Mail, 'Dec 10, 2026', 'Sent', ['#E4EEFB', '#2B6BD6'], 'Sarah Kelly', 'Awaiting reply'),
        t('Bathroom remodel quote', 'Daniel Kim', 'Email', i.Mail, 'Nov 30, 2026', 'Expired', ['#FDE4E1', '#C8392D'], 'Mike Roberts', 'Reissue'),
        t('Roof repair quote', 'Jessica Miller', 'Email', i.Mail, 'Dec 28, 2026', 'Draft', ['#EEF1EF', '#2F403B'], 'Sarah Kelly', 'Not sent'),
        t('Garden design quote', 'Amanda Taylor', 'Email', i.Mail, 'Jan 05, 2027', 'Accepted', ['#E2F1E6', '#118A4D'], 'Aaron Reed', 'Converted'),
        t('HVAC install quote', 'David Wilson', 'Email', i.Mail, 'Dec 20, 2026', 'Sent', ['#E4EEFB', '#2B6BD6'], 'Mike Roberts', 'Awaiting reply'),
        t('Shopfront sign quote', 'Chris Anderson', 'Email', i.Mail, 'Dec 15, 2026', 'Accepted', ['#E2F1E6', '#118A4D'], 'Sarah Kelly', 'Converted'),
      ],
      qTabs: [
        { t: 'Service', bg: '#0B3B29', fg: '#FFFFFF', bd: '#0B3B29' }, { t: 'Product', bg: '#FFFFFF', fg: '#0B2018', bd: '#E3E8E4' }, { t: 'Project', bg: '#FFFFFF', fg: '#0B2018', bd: '#E3E8E4' },
        { t: 'Repair', bg: '#FFFFFF', fg: '#0B2018', bd: '#E3E8E4' }, { t: 'Maintenance', bg: '#FFFFFF', fg: '#0B2018', bd: '#E3E8E4' },
      ],
      auto: [
        { t: 'Create', ic: i.FileText, bg: '#E6F2E9', fg: '#0B5B38', v: 'Customer, line items, discount and terms', v2: 'Draft', dd: false },
        { t: 'Send', ic: i.Mail, bg: '#E4EEFB', fg: '#2B6BD6', v: 'Email the quote as a PDF', v2: 'Sent', dd: false },
        { t: 'Track', ic: i.Clock, bg: '#FCEBCF', fg: '#B07A1E', v: 'Draft, sent, expired or accepted', v2: 'Live status', dd: false },
        { t: 'Convert', ic: i.ArrowRightLeft, bg: '#EEE8FB', fg: '#6B48B8', v: 'Accepted quote becomes an order', v2: 'Accepted', dd: false },
        { t: 'Invoice', ic: i.Receipt, bg: '#FFFFFF', fg: '#0B2018', v: 'Invoice from the same order', v2: 'Order', dd: false },
      ],
      channels: [
        { t: 'Customer', d: 'Linked to the customer in your CRM.', ic: i.User }, { t: 'Line items', d: 'Products and services with quantities and prices.', ic: i.ListChecks },
        { t: 'Discount & terms', d: 'Optional discount and the terms of the quote.', ic: i.Percent }, { t: 'Sent as PDF', d: 'Emailed to the customer as a real PDF.', ic: i.Mail },
      ],
      days: ['7 days', '14 days', '30 days', '60 days'].map((d, k) => ({ t: d, bg: k === 2 ? '#0B5B38' : '#FFFFFF', bd: k === 2 ? '#0B5B38' : '#C9D1CC', ic: k === 2 ? i.Check : null })),
      uses: [
        { t: 'Sales Teams', d: 'Send quotes to prospects and turn accepted ones into orders.', ic: i.Store },
        { t: 'Service Businesses', d: 'Quote jobs on site and invoice from the accepted quote.', ic: i.Briefcase },
        { t: 'Contractors & Trades', d: 'Quote a job, set a validity date and convert the accepted quote into the work order.', ic: i.Wrench },
        { t: 'Growing Businesses', d: 'Keep every quote, order and invoice in one system.', ic: i.Building2 },
      ],
      faqs: this.FAQ.map(([q, a], k) => ({
        q, a, open: this.state.open === k, hidden: this.state.open !== k, exp: this.state.open === k ? 'true' : 'false',
        sign: this.state.open === k ? i.Minus : i.Plus,
        toggle: () => this.setState(s => ({ open: s.open === k ? null : k })),
      })),
    };
  }
}
