import content from './content/content.json';

// Placeholder shell until milestone 2 builds the real layout.
export default function App() {
  return (
    <main>
      <h1>{content.app.title}</h1>
      <p>{content.app.subtitle}</p>
    </main>
  );
}
