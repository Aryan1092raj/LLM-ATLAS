import React from "react";
import { Link } from "react-router-dom";
import { FAQS } from "../data/faqContent";
import "./Faq.css";

export default function Faq() {
  return (
    <section id="faq" className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Frequently asked questions</h2>
      <div className="faq__grid">
        {FAQS.map(({ question, answer, link: [to, label] }) => (
          <details key={question} className="faq__item clay">
            <summary>{question}</summary>
            <p>{answer}</p>
            <Link className="text-link" to={to}>{label}</Link>
          </details>
        ))}
      </div>
    </section>
  );
}
