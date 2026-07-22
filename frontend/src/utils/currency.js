/**
 * Formats a numeric value into Indian Rupee currency standard with proper Unicode escape (\u20B9).
 * Prevents character encoding issues across different build platforms and mobile browsers.
 * 
 * @param {number|string} amount 
 * @returns {string} e.g. "₹1,000"
 */
export const formatINR = (amount) => {
  const num = Number(amount || 0);
  const formatted = isNaN(num) ? '0' : num.toLocaleString('en-IN');
  return `\u20B9${formatted}`;
};

/**
 * JSX component for rendering the Rupee symbol safely with fallbacks.
 */
export const RupeeSymbol = () => (
  <span className="currency-symbol font-sans inline-block" style={{ fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
    {'\u20B9'}
  </span>
);

export default formatINR;
