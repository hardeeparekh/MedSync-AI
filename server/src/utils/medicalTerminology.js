/**
 * Medical terminology dictionary for accurate medical term translations
 * Maps medical terms to their standardized versions across languages
 */

export const MEDICAL_TERMS = {
  // Common medications
  acetaminophen: { hi: 'एसिटामिनोफेन' },
  ibuprofen: { hi: 'इबुप्रोफेन' },
  aspirin: { hi: 'एस्पिरिन' },
  metformin: { hi: 'मेटफॉर्मिन' },
  lisinopril: { hi: 'लिसिनोप्रिल' },
  atorvastatin: { hi: 'एटोरवास्टेटिन' },
  omeprazole: { hi: 'ओमेप्राजोल' },
  amoxicillin: { hi: 'एमोक्सिसिलिन' },
  sertraline: { hi: 'सर्ट्रालाइन' },
  insulin: { hi: 'इंसुलिन' },

  // Conditions and diseases
  diabetes: { hi: 'मधुमेह' },
  hypertension: { hi: 'उच्च रक्तचाप' },
  arthritis: { hi: 'गठिया' },
  asthma: { hi: 'अस्थमा' },
  pneumonia: { hi: 'निमोनिया' },
  'heart disease': { hi: 'हृदय रोग' },
  depression: { hi: 'अवसाद' },
  anxiety: { hi: 'चिंता' },
  infection: { hi: 'संक्रमण' },
  fever: { hi: 'बुखार' },

  // Medical procedures and tests
  'blood pressure': { hi: 'रक्त दबाव' },
  'blood sugar': { hi: 'रक्त शर्करा' },
  'blood test': { hi: 'रक्त परीक्षण' },
  'MRI scan': { hi: 'एमआरआई स्कैन' },
  'CT scan': { hi: 'सीटी स्कैन' },
  'X-ray': { hi: 'एक्स-रे' },
  biopsy: { hi: 'बायोप्सी' },
  vaccination: { hi: 'टीकाकरण' },
  surgery: { hi: 'सर्जरी' },
  'physical therapy': { hi: 'भौतिक चिकित्सा' },

  // Dosage and administration
  tablet: { hi: 'गोली' },
  capsule: { hi: 'कैप्सूल' },
  injection: { hi: 'इंजेक्शन' },
  'oral medication': { hi: 'मौखिक दवा' },
  'topical application': { hi: 'स्थानीय अनुप्रयोग' },
  dosage: { hi: 'खुराक' },
  frequency: { hi: 'आवृत्ति' },
  'every morning': { hi: 'हर सुबह' },
  'every evening': { hi: 'हर शाम' },
  'twice daily': { hi: 'दिन में दो बार' },
  'three times daily': { hi: 'दिन में तीन बार' },
  'once daily': { hi: 'दिन में एक बार' },
  'after meals': { hi: 'भोजन के बाद' },
  'before meals': { hi: 'भोजन से पहले' },
  'with food': { hi: 'भोजन के साथ' },
  'without food': { hi: 'भोजन के बिना' },
  'as needed': { hi: 'आवश्यकतानुसार' },

  // Side effects and symptoms
  'side effect': { hi: 'दुष्प्रभाव' },
  'nausea': { hi: 'मतली' },
  'dizziness': { hi: 'चक्कर आना' },
  'headache': { hi: 'सिरदर्द' },
  'stomach pain': { hi: 'पेट दर्द' },
  'allergic reaction': { hi: 'एलर्जी प्रतिक्रिया' },
  'rash': { hi: 'चकत्ते' },

  // Medical advice
  'consult doctor': { hi: 'डॉक्टर से परामर्श लें' },
  'emergency': { hi: 'आपातकाल' },
  'contraindication': { hi: 'contraindication' },
  'interaction': { hi: 'अंतःक्रिया' },
  'refill': { hi: 'रीफिल' },
  'prescription': { hi: 'पर्चा' },

  // Units and measurements
  'milligrams': { hi: 'मिलीग्राम' },
  'mg': { hi: 'मिलीग्राम' },
  'milliliters': { hi: 'मिलीलीटर' },
  'ml': { hi: 'मिलीलीटर' },
  'hours': { hi: 'घंटे' },
  'days': { hi: 'दिन' },
  'weeks': { hi: 'सप्ताह' },
  'months': { hi: 'महीने' },
};

/**
 * Get medical term translation
 * @param {string} term - English medical term
 * @param {string} targetLanguage - Target language code (hi)
 * @returns {string} - Translated term or original if not found
 */
export const getMedicalTermTranslation = (term, targetLanguage) => {
  const termLower = term.toLowerCase();
  const termData = MEDICAL_TERMS[termLower];
  
  if (!termData) {
    return term; // Return original if not in dictionary
  }

  if (targetLanguage === 'hi') {
    return termData.hi || term;
  }
  
  return term;
};

/**
 * Get all medical terms for a specific language
 * @param {string} targetLanguage - Target language code
 * @returns {Object} - Dictionary of medical terms in target language
 */
export const getMedicalTermsDictionary = (targetLanguage) => {
  const dictionary = {};
  
  Object.entries(MEDICAL_TERMS).forEach(([engTerm, translations]) => {
    dictionary[engTerm] = translations[targetLanguage] || engTerm;
  });

  return dictionary;
};
