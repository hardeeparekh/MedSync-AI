/**
 * Readability Checker - Implements Flesch-Kincaid Grade Level and Flesch Reading Ease
 * Supports English and Hindi with language-specific adaptations
 */

import { getReadingLevelKey, getReadingLevelLabel } from './languageConfig.js';

class ReadabilityChecker {
  constructor() {
    this.complexityThreshold = 12; // Grade level considered "too complex" for medical text
    this.minWordsForAnalysis = 10;
  }

  /**
   * Analyze text readability and return comprehensive score
   * @param {string} text - Text to analyze
   * @param {string} language - Language code (en, hi)
   * @returns {Object} - Readability scores and recommendations
   */
  analyzeReadability(text, language = 'en') {
    if (!text || text.trim().length === 0) {
      return this.getEmptyResponse();
    }

    const cleanText = this.cleanText(text);
    const stats = this.getTextStatistics(cleanText, language);

    if (stats.wordCount < this.minWordsForAnalysis) {
      return this.getEmptyResponse();
    }

    let scores;
    switch (language) {
      case 'hi':
        scores = this.calculateHindiReadability(stats);
        break;
      case 'en':
      default:
        scores = this.calculateEnglishReadability(stats);
    }

    const readingLevelKey = getReadingLevelKey(scores.fleschKincaid);
    const readingLevel = getReadingLevelLabel(scores.fleschKincaid);
    const isTooComplex = scores.fleschKincaid > this.complexityThreshold;
    const recommendations = this.generateRecommendations(scores, stats, isTooComplex);

    return {
      fleschKincaid: Math.round(scores.fleschKincaid * 10) / 10,
      fleschReadingEase: Math.round(scores.fleschReadingEase * 10) / 10,
      readingLevel: readingLevelKey,
      readingLevelLabel: readingLevel,
      grade: Math.round(scores.fleschKincaid),
      isTooComplex,
      statistics: {
        wordCount: stats.wordCount,
        sentenceCount: stats.sentenceCount,
        syllableCount: stats.syllableCount,
        averageWordsPerSentence: Math.round((stats.wordCount / stats.sentenceCount) * 10) / 10,
        averageSyllablesPerWord: Math.round((stats.syllableCount / stats.wordCount) * 10) / 10,
      },
      recommendations,
    };
  }

  /**
   * Calculate Flesch-Kincaid scores for English text
   * @private
   */
  calculateEnglishReadability(stats) {
    const { wordCount, sentenceCount, syllableCount } = stats;

    if (sentenceCount === 0 || wordCount === 0) {
      return { fleschKincaid: 0, fleschReadingEase: 100 };
    }

    // Flesch-Kincaid Grade Level: 0.39 * (W/S) + 11.8 * (Sy/W) - 15.59
    const fleschKincaid =
      0.39 * (wordCount / sentenceCount) +
      11.8 * (syllableCount / wordCount) -
      15.59;

    // Flesch Reading Ease: 206.835 - 1.015 * (W/S) - 84.6 * (Sy/W)
    const fleschReadingEase =
      206.835 -
      1.015 * (wordCount / sentenceCount) -
      84.6 * (syllableCount / wordCount);

    return {
      fleschKincaid: Math.max(0, fleschKincaid),
      fleschReadingEase: Math.min(100, Math.max(0, fleschReadingEase)),
    };
  }

  /**
   * Calculate readability for Hindi text
   * Adapted algorithm for Hindi language characteristics
   * @private
   */
  calculateHindiReadability(stats) {
    const { wordCount, sentenceCount, syllableCount } = stats;

    if (sentenceCount === 0 || wordCount === 0) {
      return { fleschKincaid: 0, fleschReadingEase: 100 };
    }

    // Hindi adaptation: Hindi uses compound words (समासs) and has different structure
    // Adjusted coefficients for Hindi language
    const fleschKincaid =
      0.5 * (wordCount / sentenceCount) +
      7.5 * (syllableCount / wordCount) -
      12.0;

    const fleschReadingEase =
      200.0 -
      1.0 * (wordCount / sentenceCount) -
      50.0 * (syllableCount / wordCount);

    return {
      fleschKincaid: Math.max(0, fleschKincaid),
      fleschReadingEase: Math.min(100, Math.max(0, fleschReadingEase)),
    };
  }

  /**
   * Generate recommendations for simplifying text
   * @private
   */
  generateRecommendations(scores, stats, isTooComplex) {
    const recommendations = [];

    if (!isTooComplex) {
      recommendations.push('✓ Text is at appropriate reading level for medical content');
      return recommendations;
    }

    const avgWordsPerSentence = stats.wordCount / stats.sentenceCount;
    const avgSyllablesPerWord = stats.syllableCount / stats.wordCount;

    // Recommendations based on metrics
    if (avgWordsPerSentence > 20) {
      recommendations.push('📌 Consider shorter sentences (average: ' + Math.round(avgWordsPerSentence) + ' words). Target: 15-18 words per sentence.');
    }

    if (avgSyllablesPerWord > 1.8) {
      recommendations.push('📌 Replace longer, technical terms with simpler alternatives (average: ' + avgSyllablesPerWord.toFixed(1) + ' syllables per word).');
    }

    if (scores.fleschReadingEase < 30) {
      recommendations.push('📌 Text is very complex. Break down complex ideas into multiple shorter sentences.');
    } else if (scores.fleschReadingEase < 50) {
      recommendations.push('📌 Text is moderately complex. Consider simplifying vocabulary and sentence structure.');
    }

    if (stats.sentenceCount < 3) {
      recommendations.push('📌 Add more sentences to improve readability and break up dense content.');
    }

    recommendations.push('💡 Medical terms are acceptable; focus on sentence clarity and word simplicity.');

    return recommendations;
  }

  /**
   * Get text statistics (word count, sentence count, syllable count)
   * @private
   */
  getTextStatistics(text, language = 'en') {
    const words = this.extractWords(text);
    const sentences = this.extractSentences(text);
    const syllableCount = this.countSyllables(words, language);

    return {
      wordCount: words.length,
      sentenceCount: Math.max(1, sentences.length),
      syllableCount,
      text,
    };
  }

  /**
   * Extract words from text
   * @private
   */
  extractWords(text) {
    // A word is a run of letters, digits and combining marks.
    // Hindi vowel signs (matras) are combining marks, so they must be part of
    // the word. No \b here: in JavaScript it only knows ASCII letters, so it
    // never matches around Devanagari and every Hindi text had 0 words.
    return text.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  }

  /**
   * Extract sentences from text
   * @private
   */
  extractSentences(text) {
    // Split on sentence-ending punctuation, including the Hindi danda (। and ॥)
    const sentenceRegex = /[.!?\u0964\u0965]+(?:\s+|$)/g;
    const sentences = text.split(sentenceRegex).filter(s => s.trim().length > 0);
    return sentences;
  }

  /**
   * Count total syllables in words
   * Uses a simplified syllable counting algorithm for English and Hindi
   * @private
   */
  countSyllables(words, language = 'en') {
    let totalSyllables = 0;

    for (const word of words) {
      totalSyllables += this.countWordSyllables(word.toLowerCase(), language);
    }

    return Math.max(totalSyllables, words.length); // At minimum, one syllable per word
  }

  /**
   * Count syllables in a single word
   * Simplified algorithm for multiple languages
   * @private
   */
  countWordSyllables(word, language = 'en') {
    switch (language) {
      case 'hi':
        return this.countHindiSyllables(word);
      case 'en':
      default:
        return this.countEnglishSyllables(word);
    }
  }

  /**
   * Count syllables in English word
   * Based on vowel groups with common exception handling
   * @private
   */
  countEnglishSyllables(word) {
    if (word.length <= 3) return 1;

    let syllableCount = 0;
    let previousWasVowel = false;

    const vowels = 'aeiouy';

    for (let i = 0; i < word.length; i++) {
      const isVowel = vowels.includes(word[i]);

      if (isVowel && !previousWasVowel) {
        syllableCount++;
      }
      previousWasVowel = isVowel;
    }

    // Exceptions
    if (word.endsWith('e')) syllableCount--;
    if (word.endsWith('le') && word.length > 2 && !vowels.includes(word[word.length - 3])) {
      syllableCount++;
    }
    if (word.endsWith('ed') && !vowels.includes(word[word.length - 3])) {
      syllableCount--;
    }
    if (word.endsWith('ous')) syllableCount--;

    return Math.max(1, syllableCount);
  }

  /**
   * Count syllables in Hindi word
   * Hindi syllables based on matra (vowel markers) and consonant clusters
   * @private
   */
  countHindiSyllables(word) {
    // A word with no Devanagari letter (a drug name such as "Metformin" inside
    // Hindi text) is counted the English way.
    if (!/[\u0900-\u097F]/.test(word)) {
      return this.countEnglishSyllables(word);
    }

    // An approximation: one syllable for
    //   - each independent vowel (अ आ इ ...)
    //   - each consonant that carries a vowel, written (a matra) or inherent.
    //     A consonant followed by a virama (्) has no vowel: it is part of a
    //     conjunct such as the क in क्या.
    // The inherent vowel of a word-final consonant is silent in Hindi
    // (कमल is ka-mal), so it is not counted. It is kept when that consonant
    // closes a conjunct (सत्य is sat-ya).
    const isIndependentVowel = (ch) => (ch >= '\u0904' && ch <= '\u0914') || ch === '\u0960' || ch === '\u0961';
    const isConsonant = (ch) => (ch >= '\u0915' && ch <= '\u0939') || (ch >= '\u0958' && ch <= '\u095F');
    const isMatra = (ch) => (ch >= '\u093E' && ch <= '\u094C') || ch === '\u094E' || ch === '\u094F';
    const VIRAMA = '\u094D';
    const NUKTA = '\u093C';

    const chars = Array.from(word);
    let syllableCount = 0;
    let lastWasBareConsonant = false;

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];

      if (isIndependentVowel(ch)) {
        syllableCount++;
        lastWasBareConsonant = false;
        continue;
      }
      if (!isConsonant(ch)) continue; // signs such as anusvara (ं) and visarga (ः)

      // What follows the consonant, skipping a nukta (the dot in ज़)
      let next = i + 1;
      if (chars[next] === NUKTA) next++;
      const following = chars[next];

      if (following === VIRAMA) {
        lastWasBareConsonant = false; // no vowel: part of a conjunct
        continue;
      }
      syllableCount++;
      const closesConjunct = chars[i - 1] === VIRAMA;
      lastWasBareConsonant = !isMatra(following) && !closesConjunct;
    }

    // Silent final vowel, except in a one-syllable word
    if (lastWasBareConsonant && syllableCount > 1) {
      syllableCount--;
    }

    return Math.max(1, syllableCount);
  }

  /**
   * Clean text for analysis
   * @private
   */
  cleanText(text) {
    return text
      .replace(/\s+/g, ' ') // Normalize whitespace
      // Remove special characters. Kept: letters, digits, combining marks (Hindi
      // vowel signs are marks, and removing them broke every Hindi word) and
      // the sentence ends . ! ? । ॥
      .replace(/[^\p{L}\p{M}\p{N}\s.!?\u0964\u0965]/gu, '')
      .trim();
  }

  /**
   * Get empty response for insufficient text
   * @private
   */
  getEmptyResponse() {
    return {
      fleschKincaid: 0,
      fleschReadingEase: 0,
      readingLevel: 'unknown', // standardized as key
      readingLevelLabel: 'Unknown', // standardized as label
      grade: 0,
      isTooComplex: false,
      statistics: {
        wordCount: 0,
        sentenceCount: 0,
        syllableCount: 0,
        averageWordsPerSentence: 0,
        averageSyllablesPerWord: 0,
      },
      recommendations: ['Text is too short to analyze.'],
    };
  }

  /**
   * Get complexity assessment string
   * @param {number} score - Flesch Reading Ease score (0-100)
   * @returns {string} - Human-readable complexity assessment
   */
  getComplexityAssessment(score) {
    if (score >= 90) return 'Very Easy';
    if (score >= 80) return 'Easy';
    if (score >= 70) return 'Fairly Easy';
    if (score >= 60) return 'Standard';
    if (score >= 50) return 'Fairly Difficult';
    if (score >= 30) return 'Difficult';
    return 'Very Difficult';
  }
}

export default new ReadabilityChecker();
