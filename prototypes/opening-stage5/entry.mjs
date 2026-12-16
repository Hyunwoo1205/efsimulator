import { start as openVenue } from '../opening-stage4/venue.mjs';
import { createShow } from './show.mjs';

export function start(mount,data){
  return openVenue(mount,data,createShow);
}
