'use server';

import type {
  CreateEventActionResult,
  EventDate,
  SubmitAvailabilityActionResult,
} from './actions/types';
import * as eventRead from './actions/event-read';
import * as eventWrite from './actions/event-write';
import * as availability from './actions/availability';
import * as participantLinks from './actions/participant-links';

export type {
  CreateEventSuccessResult,
  CreateEventErrorResult,
  CreateEventActionResult,
  SubmitAvailabilityWarningCode,
  SubmitAvailabilityActionResult,
} from './actions/types';

export async function createEvent(formData: FormData): Promise<CreateEventActionResult> {
  return eventWrite.createEvent(formData);
}

export async function getParticipantById(participantId: string, eventId: string) {
  return eventRead.getParticipantById(participantId, eventId);
}

export async function getEvent(publicToken: string) {
  return eventRead.getEvent(publicToken);
}

export async function touchEventLastAccessedIfStale(
  ...args: Parameters<typeof eventRead.touchEventLastAccessedIfStale>
) {
  return eventRead.touchEventLastAccessedIfStale(...args);
}

export async function getParticipants(...args: Parameters<typeof eventRead.getParticipants>) {
  return eventRead.getParticipants(...args);
}

export async function getAvailabilities(...args: Parameters<typeof eventRead.getAvailabilities>) {
  return eventRead.getAvailabilities(...args);
}

export async function getFinalizedDateIds(eventId: string, finalDateId: string | null) {
  return eventRead.getFinalizedDateIds(eventId, finalDateId);
}

export async function getEventDates(eventId: string): Promise<EventDate[]> {
  return eventRead.getEventDates(eventId);
}

export async function submitAvailability(
  formData: FormData,
): Promise<SubmitAvailabilityActionResult> {
  return availability.submitAvailability(formData);
}

export async function finalizeEvent(eventId: string, dateIds: string[]) {
  return eventWrite.finalizeEvent(eventId, dateIds);
}

export async function getEventInfoFromUrl(eventUrl: string) {
  return eventRead.getEventInfoFromUrl(eventUrl);
}

export async function copyAvailabilityBetweenEvents(
  ...args: Parameters<typeof availability.copyAvailabilityBetweenEvents>
) {
  return availability.copyAvailabilityBetweenEvents(...args);
}

export async function linkMyParticipantAnswerById(
  ...args: Parameters<typeof participantLinks.linkMyParticipantAnswerById>
) {
  return participantLinks.linkMyParticipantAnswerById(...args);
}

export async function unlinkMyParticipantAnswerByEventPublicToken(
  ...args: Parameters<typeof participantLinks.unlinkMyParticipantAnswerByEventPublicToken>
) {
  return participantLinks.unlinkMyParticipantAnswerByEventPublicToken(...args);
}

export async function getMyLinkedParticipantIdForEvent(eventId: string): Promise<string | null> {
  return participantLinks.getMyLinkedParticipantIdForEvent(eventId);
}

export async function addEventDates(formData: FormData) {
  return eventWrite.addEventDates(formData);
}

export async function checkParticipantExists(eventId: string, name: string) {
  return eventRead.checkParticipantExists(eventId, name);
}
