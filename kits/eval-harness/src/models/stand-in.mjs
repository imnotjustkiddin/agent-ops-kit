// STAND-IN JUDGE: not a model. It gives short answers a high score and long ones a low score.
// It is here so that you can see the judge part work for free, and see it fail the agreement test.
export default () => ({
  async call({ user }) {
    const { answer, questions } = JSON.parse(user), n = answer.split(/\s+/).length;
    const s = n <= 8 ? 4 : n <= 16 ? 3 : 2;
    return { text: JSON.stringify({ scores: Object.fromEntries(questions.map(q => [q.id, s])), reason: `${n} words` }), usage: { input_tokens: 0, output_tokens: 0 } };
  },
});
