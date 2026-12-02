export default function SuggestedQuestions({
  questions,
  onSelect,
  disabled,
  heading,
}: {
  questions: string[];
  onSelect: (question: string) => void;
  disabled?: boolean;
  heading?: string;
}) {
  if (!questions.length) return null;
  return (
    <div className="suggested-questions">
      <p className="suggested-questions-heading">{heading || 'Suggested questions'}</p>
      <div className="suggested-questions-list">
        {questions.map((question) => (
          <button
            key={question}
            type="button"
            className="suggested-question"
            disabled={disabled}
            onClick={() => onSelect(question)}
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
