import {solveTour} from './playtime-core.mjs';

self.onmessage = ({data}) => {
  self.postMessage(solveTour(data));
  self.close();
};
