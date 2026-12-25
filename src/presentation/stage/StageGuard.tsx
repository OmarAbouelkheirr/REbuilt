import { Component, type ReactNode } from 'react';
import { useDeck } from '../deck';

/** Seconds between tries. Chrome lifts its block on 3D by itself after about two minutes. */
const RETRY = 10;

/**
 * The talk must go on without the graphics card. If 3D cannot start, the slides, the videos and the
 * keys keep working over a still picture of the city, and the stage tries again in the background.
 */
export class StageGuard extends Component<{ children: ReactNode }, { down: boolean }> {
  state = { down: false };
  private timer = 0;

  static getDerivedStateFromError() {
    return { down: true };
  }

  componentDidCatch() {
    this.retry();
  }

  componentDidMount() {
    window.addEventListener('stage-lost', this.lost);
  }

  componentWillUnmount() {
    window.removeEventListener('stage-lost', this.lost);
    window.clearTimeout(this.timer);
  }

  private lost = () => {
    this.setState({ down: true });
    this.retry();
  };

  private retry() {
    useDeck.setState({ ready: true });
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.setState({ down: false }), RETRY * 1000);
  }

  render() {
    return (
      <>
        <img className="deck-still" src="/presentation/city.jpg" alt="" />
        {!this.state.down && this.props.children}
      </>
    );
  }
}
