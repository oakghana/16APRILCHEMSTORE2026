/**
 * Convert numbers to English words
 * Examples: 5 -> "five", 123 -> "one hundred twenty-three"
 */

const ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'
];

const TEENS = [
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
  'sixteen', 'seventeen', 'eighteen', 'nineteen'
];

const TENS = [
  '', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'
];

const SCALES = [
  '', 'thousand', 'million', 'billion', 'trillion'
];

export function numberToWords(num: number): string {
  if (num === 0) return 'zero';
  if (num < 0) return 'minus ' + numberToWords(-num);

  const integerPart = Math.floor(num);
  const decimalPart = Math.round((num - integerPart) * 100);

  let words = convertIntegerToWords(integerPart);

  if (decimalPart > 0) {
    words += ' point ' + convertIntegerToWords(decimalPart);
  }

  return words;
}

function convertIntegerToWords(num: number): string {
  if (num === 0) return '';

  let scaleIndex = 0;
  const parts = [];

  while (num > 0) {
    const group = num % 1000;
    if (group !== 0) {
      parts.unshift(convertGroupToWords(group) + (scaleIndex > 0 ? ' ' + SCALES[scaleIndex] : ''));
    }
    num = Math.floor(num / 1000);
    scaleIndex++;
  }

  return parts.join(' ').trim();
}

function convertGroupToWords(num: number): string {
  if (num === 0) return '';

  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;

  let words = '';

  if (hundreds > 0) {
    words += ONES[hundreds] + ' hundred';
  }

  if (remainder > 0) {
    if (words) words += ' ';
    if (remainder < 10) {
      words += ONES[remainder];
    } else if (remainder < 20) {
      words += TEENS[remainder - 10];
    } else {
      const tens = Math.floor(remainder / 10);
      const ones = remainder % 10;
      words += TENS[tens];
      if (ones > 0) {
        words += '-' + ONES[ones];
      }
    }
  }

  return words;
}
