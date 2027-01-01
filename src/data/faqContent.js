/** Shown on the home page and in the HTML that search engines read. `link` is [path, label]. */
export const FAQS = [
  {
    question: "Where do the prices come from?",
    answer: "Most prices come from OpenRouter and can differ from a model maker's own price. Model pages name the source and the day we checked it, or say so when the date is unknown.",
    link: ["/llm-price-changes", "See recent price changes"]
  },
  {
    question: "How often is the data updated?",
    answer: "OpenRouter prices refresh about once an hour. New models and benchmark scores are collected once a week.",
    link: ["/changelog", "Open the changelog"]
  },
  {
    question: "What is an Arena score?",
    answer: "People compare two anonymous answers and vote for the better one. Those votes become a rating, so a higher score means a model's answers were preferred more often. A small gap may not be a real difference.",
    link: ["/rankings", "See the rankings"]
  },
  {
    question: "What is a token?",
    answer: "A token is a small piece of text. One token is about 0.75 English words, so 1 million tokens is about 750,000 words. Code and other languages differ.",
    link: ["/calculator", "Turn your usage into a cost"]
  },
  {
    question: "What is the difference between input, cached and output tokens?",
    answer: "Input is what you send and output is what the model writes. Cached input is text you send again, such as the same repo, and many providers charge less for it.",
    link: ["/cheapest-llm-for-repeated-context", "Find the cheapest model with caching"]
  },
  {
    question: "Which model gives the best value?",
    answer: "It depends on how many tokens you use. The best value list shows models that score close to the top, cheapest first for your token volume.",
    link: ["/rankings/value", "Open the best value list"]
  },
  {
    question: "What does open weights mean?",
    answer: "You can download the model and run it on your own hardware. Closed models are only available through an API or app. Check the license before commercial use.",
    link: ["/best-open-weight-llm", "See the best open-weight models"]
  },
  {
    question: "Can I use this data in my own app?",
    answer: "Yes. The API is free and needs no account or key. If you show Arena scores, credit the LMArena leaderboard dataset, CC BY 4.0.",
    link: ["/developers", "Read the API docs"]
  }
];
