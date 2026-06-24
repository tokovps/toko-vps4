const Setting = require('../models/Setting');

async function getSettings() {
  let s = await Setting.findOne({ key: 'global' });
  if (!s) s = await Setting.create({ key: 'global' });
  return s;
}

async function updateSetting(patch) {
  return Setting.findOneAndUpdate({ key: 'global' }, patch, { new: true, upsert: true });
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// Resolve banner + caption field name for a (category, tier)
function tierFields(category, tier) {
  const cap = capitalize(tier);
  return { banner: `${category}${cap}Banner`, caption: `${category}${cap}Caption` };
}

// Get spec text & price for (category, slot 1..3)
function specOf(settings, category, slot) {
  return {
    spec: settings[`${category}Spec${slot}`] || '',
    price: settings[`${category}Price${slot}`] || 0,
  };
}

// Scope mapping for admin banner/caption editor
const BANNER_SCOPES = {
  home: { banner: 'homeBanner', label: 'Beranda' },
  payment: { banner: 'paymentBanner', label: 'Pembayaran' },
  orders: { banner: 'myOrdersBanner', label: 'Pesanan Saya' },
  vpsLow: { banner: 'vpsLowBanner', label: 'VPS LOW' },
  vpsBasic: { banner: 'vpsBasicBanner', label: 'VPS BASIC' },
  vpsMedium: { banner: 'vpsMediumBanner', label: 'VPS MEDIUM' },
  rdpLow: { banner: 'rdpLowBanner', label: 'RDP LOW' },
  rdpBasic: { banner: 'rdpBasicBanner', label: 'RDP BASIC' },
  rdpMedium: { banner: 'rdpMediumBanner', label: 'RDP MEDIUM' },
};

const CAPTION_SCOPES = {
  home: { caption: 'homeCaption', label: 'Beranda' },
  payment: { caption: 'paymentCaption', label: 'Pembayaran' },
  orders: { caption: 'myOrdersCaption', label: 'Pesanan Saya' },
  vpsLow: { caption: 'vpsLowCaption', label: 'VPS LOW' },
  vpsBasic: { caption: 'vpsBasicCaption', label: 'VPS BASIC' },
  vpsMedium: { caption: 'vpsMediumCaption', label: 'VPS MEDIUM' },
  rdpLow: { caption: 'rdpLowCaption', label: 'RDP LOW' },
  rdpBasic: { caption: 'rdpBasicCaption', label: 'RDP BASIC' },
  rdpMedium: { caption: 'rdpMediumCaption', label: 'RDP MEDIUM' },
  contactAdmin: { caption: 'contactAdminCaption', label: 'CS Admin' },
  joinChannel: { caption: 'joinChannelCaption', label: 'Join Channel' },
  successPayment: { caption: 'successPaymentCaption', label: 'Sukses Pembayaran' },
  rejectPayment: { caption: 'rejectPaymentCaption', label: 'Reject Pembayaran' },
  processingOrder: { caption: 'processingOrderCaption', label: 'Processing Order' },
};

// Resolve regions list per category from settings
function regionsOf(settings, category) {
  return Array.isArray(settings[`${category}Regions`]) ? settings[`${category}Regions`] : [];
}

// VPS OS families (array of strings)
function vpsOsFamilies(settings) {
  return Array.isArray(settings.vpsOsFamilies) ? settings.vpsOsFamilies : [];
}

// VPS OS versions for a given family
function vpsOsVersionsOf(settings, family) {
  const map = settings.vpsOsVersions || {};
  return Array.isArray(map[family]) ? map[family] : [];
}

function rdpWindowsVersions(settings) {
  return Array.isArray(settings.rdpWindowsVersions) ? settings.rdpWindowsVersions : [];
}
function rdpLinuxVersions(settings) {
  return Array.isArray(settings.rdpLinuxVersions) ? settings.rdpLinuxVersions : [];
}

// Warranty text per tier
function warrantyOf(settings, tier) {
  const cap = capitalize(tier);
  return settings[`tierWarranty${cap}`] || '';
}

// Payment methods list
const PAYMENT_METHOD_DEFS = [
  { key: 'qris',  label: 'QRIS',  imgField: 'qrisImage',      capField: 'paymentCaption',    togField: 'payQrisEnabled' },
  { key: 'dana',  label: 'DANA',  imgField: 'payDanaImage',   capField: 'payDanaCaption',    togField: 'payDanaEnabled' },
  { key: 'ovo',   label: 'OVO',   imgField: 'payOvoImage',    capField: 'payOvoCaption',     togField: 'payOvoEnabled' },
  { key: 'gopay', label: 'GoPay', imgField: 'payGopayImage',  capField: 'payGopayCaption',   togField: 'payGopayEnabled' },
];

function allPaymentMethods(settings) {
  return PAYMENT_METHOD_DEFS.map(d => ({
    key: d.key, label: d.label,
    image: settings[d.imgField],
    caption: settings[d.capField],
    enabled: (settings[d.togField] || 'off') === 'on',
    imgField: d.imgField, capField: d.capField, togField: d.togField,
  }));
}

function enabledPaymentMethods(settings) {
  return allPaymentMethods(settings).filter(m => m.enabled);
}

function paymentMethodByKey(settings, key) {
  return allPaymentMethods(settings).find(m => m.key === key);
}

module.exports = {
  getSettings, updateSetting, tierFields, specOf,
  BANNER_SCOPES, CAPTION_SCOPES,
  regionsOf, vpsOsFamilies, vpsOsVersionsOf,
  rdpWindowsVersions, rdpLinuxVersions, warrantyOf,
  PAYMENT_METHOD_DEFS, allPaymentMethods, enabledPaymentMethods, paymentMethodByKey,
};
