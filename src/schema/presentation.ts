const labels: Record<string, string> = {
  q: 'Search Query', text: 'Search Query', url: 'URL', job_url: 'Job URL', all_tabs: 'All Tabs',
  num_of_posts: 'Number of Posts', page_turning: 'Number of Pages', sort_by: 'Sort Order',
  product_id: 'Product ID', author_id: 'Author ID', keyword: 'Keyword', flase: 'False', true: 'True', false: 'False',
};
export function englishText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && /^[\x20-\x7e\r\n\t]+$/.test(value);
}
export function englishLabel(value: unknown, key: string): string {
  if (labels[key]) return labels[key];
  if (englishText(value)) return value;
  const words = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return englishText(words) ? words.replace(/\b\w/g, letter => letter.toUpperCase()) : 'Option';
}
export function selectorKind(value: unknown): 'missing' | 'dynamic' | 'literal' {
  if (typeof value !== 'string' || !value.trim()) return 'missing';
  return value.includes('{{') && value.includes('}}') ? 'dynamic' : 'literal';
}
