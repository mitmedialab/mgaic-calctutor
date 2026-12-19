/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { EventBatch } from '../models/EventBatch';
import type { Recorded } from '../models/Recorded';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class AddonsService {
    /**
     * Record Board Events
     * Keep a batch of one tab's events, as the signed-in person's.
     *
     * Each event's time is also kept moved onto the server's clock
     * (`aligned_ms`): by how far the tab's clock was from the server's when the
     * batch arrived, less nothing for the trip, which is short beside a stroke.
     * So two people's events, from two machines whose clocks differ, fall on one
     * timeline.
     * @returns Recorded Successful Response
     * @throws ApiError
     */
    public static addonsBoardRecorderRecord({
        workspaceId,
        requestBody,
        autoconnect,
    }: {
        workspaceId: string,
        requestBody: EventBatch,
        autoconnect?: any,
    }): CancelablePromise<Recorded> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/addons/board-recorder/workspaces/{workspace_id}/events',
            path: {
                'workspace_id': workspaceId,
            },
            query: {
                'autoconnect': autoconnect,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Export Board Events
     * Every event kept for the workspace, as JSON Lines, in the order they
     * happened on the server's clock (then by tab and place, for a tie).
     * @returns any Successful Response
     * @throws ApiError
     */
    public static addonsBoardRecorderExport({
        workspaceId,
        autoconnect,
    }: {
        workspaceId: string,
        autoconnect?: any,
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/addons/board-recorder/workspaces/{workspace_id}/events.jsonl',
            path: {
                'workspace_id': workspaceId,
            },
            query: {
                'autoconnect': autoconnect,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
