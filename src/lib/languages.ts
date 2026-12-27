export interface LanguageOption {
  code: string;
  label: string;
  native: string;
  speechCode: string;
}

/**
 * Auto-detect plus English (India) and all 22 scheduled Indian languages.
 */
export const INDIAN_LANGUAGES: LanguageOption[] = [
  { code: 'auto', label: 'Auto', native: 'Auto-detect', speechCode: 'en-IN' },
  { code: 'English', label: 'English', native: 'English (India)', speechCode: 'en-IN' },
  { code: 'Hindi', label: 'Hindi', native: 'हिन्दी', speechCode: 'hi-IN' },
  { code: 'Kannada', label: 'Kannada', native: 'ಕನ್ನಡ', speechCode: 'kn-IN' },
  { code: 'Telugu', label: 'Telugu', native: 'తెలుగు', speechCode: 'te-IN' },
  { code: 'Tamil', label: 'Tamil', native: 'தமிழ்', speechCode: 'ta-IN' },
  { code: 'Malayalam', label: 'Malayalam', native: 'മലയാളം', speechCode: 'ml-IN' },
  { code: 'Marathi', label: 'Marathi', native: 'मराठी', speechCode: 'mr-IN' },
  { code: 'Bengali', label: 'Bengali', native: 'বাংলা', speechCode: 'bn-IN' },
  { code: 'Gujarati', label: 'Gujarati', native: 'ગુજરાતી', speechCode: 'gu-IN' },
  { code: 'Punjabi', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', speechCode: 'pa-IN' },
  { code: 'Odia', label: 'Odia', native: 'ଓଡ଼ିଆ', speechCode: 'or-IN' },
  { code: 'Assamese', label: 'Assamese', native: 'অসমীয়া', speechCode: 'as-IN' },
  { code: 'Urdu', label: 'Urdu', native: 'اردو', speechCode: 'ur-IN' },
  { code: 'Sanskrit', label: 'Sanskrit', native: 'संस्कृतम्', speechCode: 'sa-IN' },
  { code: 'Konkani', label: 'Konkani', native: 'कोंकणी', speechCode: 'kok-IN' },
  { code: 'Sindhi', label: 'Sindhi', native: 'सिंधी / سنڌي', speechCode: 'sd-IN' },
  { code: 'Nepali', label: 'Nepali', native: 'नेपाली', speechCode: 'ne-IN' },
  { code: 'Maithili', label: 'Maithili', native: 'मैथिली', speechCode: 'mai-IN' },
  { code: 'Dogri', label: 'Dogri', native: 'डोगरी', speechCode: 'doi-IN' },
  { code: 'Manipuri', label: 'Manipuri', native: 'মৈতৈলোন্', speechCode: 'mni-IN' },
  { code: 'Santali', label: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', speechCode: 'sat-IN' },
  { code: 'Bodo', label: 'Bodo', native: 'बर\'', speechCode: 'brx-IN' },
  { code: 'Kashmiri', label: 'Kashmiri', native: 'कॉशुर / کٲشُر', speechCode: 'ks-IN' },
];

export function getLanguageOption(code: string): LanguageOption {
  return INDIAN_LANGUAGES.find((l) => l.code === code) ?? INDIAN_LANGUAGES[0];
}
