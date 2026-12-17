<script lang="ts">
    import {
        SvelteFlow,
        Controls,
        Background,
        BackgroundVariant,
        MiniMap,
    } from "@xyflow/svelte";
    import "@xyflow/svelte/dist/style.css";
    import { onMount, onDestroy, untrack } from "svelte";
    import { deserialize } from "$app/forms";
    import { fade } from "svelte/transition";
    import { Check, Plus } from "lucide-svelte";
    import MapNode from "./MapNode.svelte";

    const nodeTypes = { mapNode: MapNode };

    interface Props {
        notes?: any[];
        initialEdges?: any[];
        onNoteDropped?: () => void;
    }

    let { notes = [], initialEdges = [], onNoteDropped }: Props = $props();

    // Convert notes to Svelte Flow nodes
    let nodes = $state<any[]>([]);
    let edges = $state<any[]>([]);
    let mapError = $state<string | null>(null);

    const submitMapAction = async (action: string, formData: FormData) => {
        const response = await fetch(action, { method: "POST", body: formData });
        const result = deserialize(await response.text());
        if (result.type !== "success" || !result.data?.success) {
            const message = result.type === "failure" && typeof result.data?.error === "string"
                ? result.data.error
                : "Map change could not be saved";
            throw new Error(message);
        }
        return result.data as Record<string, any>;
    };

    const handleNodeDelete = async (id: string) => {
        // Store original nodes for rollback
        const originalNodes = nodes;
        nodes = nodes.filter((n: any) => n.id !== id);  // optimistic remove
        const formData = new FormData();
        formData.append("id", id);
        try {
            await submitMapAction("/map?/removeFromMap", formData);
            mapError = null;
            if (onNoteDropped) onNoteDropped();
        } catch (error) {
            mapError = error instanceof Error ? error.message : "Failed to remove note from map";
            // Rollback on failure
            nodes = originalNodes;
        }
    };

    $effect(() => {
        // Preserve existing nodes to avoid losing optimistic updates
        const newNodes = notes.map((note: any) => {
            // Find existing node to preserve position and other properties
            const existing = untrack(() => nodes.find((n) => n.id === note.id));
            return {
                id: note.id,
                type: "mapNode",
                position: existing
                    ? existing.position
                    : {
                          x: note.position_x || Math.random() * 200,
                          y: note.position_y || Math.random() * 200,
                      },
                data: { label: note.title || "Untitled Note", onDelete: handleNodeDelete },
            };
        });

        // Only update if the list of node IDs actually changed
        const existingIds = untrack(() => nodes.map((n) => n.id).sort());
        const newIds = newNodes.map((n) => n.id).sort();

        if (existingIds.join(',') !== newIds.join(',') || newNodes.some((nn, i) => nodes[i]?.data?.label !== nn.data?.label)) {
            nodes = newNodes;
        }

        // Update edges from server data
        const newEdges = initialEdges.map((edge: any) => ({
            id: edge.id,
            source: edge.source_id,
            target: edge.target_id,
            style: "stroke: #365744; stroke-width: 2px;",
            animated: false,
        }));

        // Only update edges if they actually changed
        const existingEdgeIds = untrack(() => edges.map((e) => e.id).sort());
        const newEdgeIds = newEdges.map((e) => e.id).sort();

        if (existingEdgeIds.join(',') !== newEdgeIds.join(',')) {
            edges = newEdges;
        }
    });

    let saveTimeout: ReturnType<typeof setTimeout>;
    let showConnectPanel = $state(false);
    let connectFrom = $state('');
    let connectTo = $state('');

    let isConnecting = $state(false);

    // Cleanup timeouts on unmount
    onDestroy(() => {
        if (saveTimeout) clearTimeout(saveTimeout);
    });

    const handleManualConnect = async () => {
        if (connectFrom && connectTo && connectFrom !== connectTo) {
            isConnecting = true;
            try {
                if (await onConnect({ source: connectFrom, target: connectTo })) {
                    connectFrom = '';
                    connectTo = '';
                }
            } finally {
                isConnecting = false;
            }
        }
    };

    const closePanel = () => {
        showConnectPanel = false;
        connectFrom = '';
        connectTo = '';
    };

    const onNodeDragStop = (event: any, node?: any, nodes?: any) => {
        if (!node) return;
        // Debounce saving position to DB
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(async () => {
            const formData = new FormData();
            formData.append("id", node.id);
            formData.append("position_x", node.position.x.toString());
            formData.append("position_y", node.position.y.toString());

            try {
                await submitMapAction("/map?/updateNodePosition", formData);
                mapError = null;
            } catch (error) {
                mapError = error instanceof Error ? error.message : "Failed to save note position";
            }
        }, 500);
    };

    let wrapper: HTMLElement;
    let isSaving = $state(false);

    const saveConnections = async () => {
        isSaving = true;
        try {
            // Edges are already saved as they're created, this is just to confirm
            await new Promise(resolve => setTimeout(resolve, 300));
        } finally {
            isSaving = false;
        }
    };

    const onDragOver = (event: DragEvent) => {
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "move";
        }
    };

    const onDrop = async (event: DragEvent) => {
        event.preventDefault();

        // Ensure we only process drops containing our SvelteFlow type
        const noteId = event.dataTransfer?.getData("application/svelteflow");
        if (!noteId || !wrapper) return;

        // Calculate drop position relative to the flow view
        const reactFlowBounds = wrapper.getBoundingClientRect();
        const position_x = event.clientX - reactFlowBounds.left;
        const position_y = event.clientY - reactFlowBounds.top;

        // Find all edges involving this note
        const relatedEdges = initialEdges.filter((edge: any) =>
            edge.source_id === noteId || edge.target_id === noteId
        );

        // Collect all connected note IDs (other endpoints)
        const connectedNoteIds = new Set<string>();
        for (const edge of relatedEdges) {
            if (edge.source_id === noteId) connectedNoteIds.add(edge.target_id);
            if (edge.target_id === noteId) connectedNoteIds.add(edge.source_id);
        }

        // Optimistically add the dropped note
        const newNodes = [
            {
                id: noteId,
                type: "mapNode",
                position: { x: position_x, y: position_y },
                data: { label: "Loading…", onDelete: handleNodeDelete },
            },
        ];

        // Optimistically add connected notes
        let minX = position_x;
        for (const connectedId of connectedNoteIds) {
            if (!nodes.some((n: any) => n.id === connectedId)) {
                minX -= 150;
                newNodes.push({
                    id: connectedId,
                    type: "mapNode",
                    position: { x: minX, y: position_y },
                    data: { label: "Loading…", onDelete: handleNodeDelete },
                });
            }
        }

        // Store original state for rollback
        const originalNodes = nodes;
        const originalEdges = edges;

        nodes = [...nodes, ...newNodes];

        // Add the related edges
        const newEdges = relatedEdges.map((edge: any) => ({
            id: edge.id,
            source: edge.source_id,
            target: edge.target_id,
            style: "stroke: #365744; stroke-width: 2px;",
            animated: false,
        }));
        edges = [...edges, ...newEdges];

        // Save positions to DB
        const formData = new FormData();
        formData.append("id", noteId);
        formData.append("position_x", position_x.toString());
        formData.append("position_y", position_y.toString());

        try {
            await submitMapAction("/map?/updateNodePosition", formData);

            // Also add connected notes to map
            minX = position_x;
            for (const connectedId of connectedNoteIds) {
                if (newNodes.some((n: any) => n.id === connectedId)) {
                    minX -= 150;
                    const formData2 = new FormData();
                    formData2.append("id", connectedId);
                    formData2.append("position_x", minX.toString());
                    formData2.append("position_y", position_y.toString());
                    await submitMapAction("/map?/updateNodePosition", formData2);
                }
            }

            mapError = null;
            if (onNoteDropped) {
                onNoteDropped();
            }
        } catch (error) {
            mapError = error instanceof Error ? error.message : "Failed to add note to map";
            // Revert optimistic updates on failure
            nodes = originalNodes;
            edges = originalEdges;
            if (onNoteDropped) onNoteDropped();
        }
    };

    const onConnect = async (params: any) => {
        // Optimistically add edge to UI
        const tempId = `temp-${Date.now()}-${Math.random()}`;
        edges = [
            ...edges,
            {
                id: tempId,
                source: params.source,
                target: params.target,
                style: "stroke: #365744; stroke-width: 2px;",
                animated: false,
            },
        ];

        // Save edge to DB
        const formData = new FormData();
        formData.append("source_id", params.source);
        formData.append("target_id", params.target);

        try {
            const data = await submitMapAction("/map?/createEdge", formData);
            if (!data.edge?.id) throw new Error("Connection could not be confirmed");
            edges = edges.map((edge: any) => edge.id === tempId ? { ...edge, id: data.edge.id } : edge);
            mapError = null;
            return true;
        } catch (error) {
            mapError = error instanceof Error ? error.message : "Failed to save connection";
            // Revert on failure
            edges = edges.filter((e: any) => e.id !== tempId);
            return false;
        }
    };

    const onDelete = async ({
        nodes: deletedNodes,
        edges: deletedEdges,
    }: any) => {
        mapError = null;
        // Handle edges
        for (const edge of deletedEdges) {
            const formData = new FormData();
            formData.append("id", edge.id);
            try {
                await submitMapAction("/map?/deleteEdge", formData);
            } catch (error) {
                mapError = error instanceof Error ? error.message : "Failed to delete connection";
                if (!edges.some((existing: any) => existing.id === edge.id)) edges = [...edges, edge];
            }
        }

        // Handle nodes removed from map (put them back in sidebar)
        for (const node of deletedNodes) {
            const formData = new FormData();
            formData.append("id", node.id);
            try {
                await submitMapAction("/map?/removeFromMap", formData);
            } catch (error) {
                mapError = error instanceof Error ? error.message : "Failed to remove note from map";
                if (!nodes.some((existing: any) => existing.id === node.id)) nodes = [...nodes, node];
            }
        }

        if (deletedNodes.length > 0 && onNoteDropped) {
            // Resync unmapped/mapped notes
            const resyncTimeout = setTimeout(() => onNoteDropped(), 100);
            // Ensure timeout is cleared on unmount (in case onDelete is pending)
            return () => clearTimeout(resyncTimeout);
        }
    };

    const onNodeClick = (...args: any[]) => {
        // Can add click-to-open logic later if requested
    };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    bind:this={wrapper}
    class="w-full h-full relative"
    in:fade={{ duration: 300 }}
>
    <!-- Action Buttons -->
    <div class="absolute top-6 right-6 z-10 flex gap-2 items-center">
        <button
            onclick={saveConnections}
            disabled={isSaving}
            class="px-4 py-2 rounded-lg bg-resin-paper border border-resin-charcoal/8 text-resin-charcoal font-medium text-sm hover:bg-resin-raised transition-colors disabled:opacity-50 inline-flex items-center gap-2"
        >
            <Check size={16} strokeWidth={1.5} aria-hidden="true" />
            {isSaving ? 'Saving…' : 'Save'}
        </button>

        <form method="POST" action="/map?/clearMap" class="inline">
            <button
                type="submit"
                onclick={(event) => {
                    if (!confirm("Remove every note from the map? Your notes will remain saved.")) {
                        event.preventDefault();
                    }
                }}
                class="px-4 py-2 rounded-lg bg-resin-paper border border-resin-charcoal/8 text-resin-error font-medium text-sm hover:bg-resin-error/8 transition-colors"
            >
                Clear
            </button>
        </form>

        <button
            onclick={() => (showConnectPanel = true)}
            class="px-4 py-2 rounded-lg bg-resin-charcoal text-white font-medium text-sm hover:bg-resin-forest transition-colors inline-flex items-center gap-2"
        >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            Connect notes
        </button>
    </div>

    {#if mapError}
        <div class="absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-resin-error/20 bg-resin-error/8 px-4 py-2 text-sm font-medium text-resin-error" role="alert">
            {mapError}
        </div>
    {/if}

    <!-- Connect Panel -->
    {#if showConnectPanel}
        <div class="absolute top-16 right-6 z-20 bg-resin-paper rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.06)] p-6 w-80 border border-resin-charcoal/8">
            <h3 class="font-medium text-resin-charcoal mb-4">Connect two notes</h3>

            <div class="space-y-4">
                <div>
	                    <label for="connect-from-note" class="block text-xs font-medium text-resin-muted mb-2">From</label>
	                    <select
                            id="connect-from-note"
	                        bind:value={connectFrom}
                        class="w-full px-3 py-2 rounded-lg border border-resin-charcoal/8 bg-white text-resin-charcoal focus:outline-none focus:border-resin-amber/40 focus:ring-2 focus:ring-resin-amber/15 text-sm"
                    >
                        <option value="">Select a note</option>
                        {#each nodes as node (node.id)}
                            <option value={node.id}>{node.data.label}</option>
                        {/each}
                    </select>
                </div>

                <div>
	                    <label for="connect-to-note" class="block text-xs font-medium text-resin-muted mb-2">To</label>
	                    <select
                            id="connect-to-note"
	                        bind:value={connectTo}
                        class="w-full px-3 py-2 rounded-lg border border-resin-charcoal/8 bg-white text-resin-charcoal focus:outline-none focus:border-resin-amber/40 focus:ring-2 focus:ring-resin-amber/15 text-sm"
                    >
                        <option value="">Select a note</option>
                        {#each nodes as node (node.id)}
                            <option value={node.id}>{node.data.label}</option>
                        {/each}
                    </select>
                </div>

                <div class="flex gap-2 pt-2">
                    <button
                        onclick={handleManualConnect}
                        disabled={!connectFrom || !connectTo || connectFrom === connectTo || isConnecting}
                        class="flex-1 px-4 py-2 rounded-lg bg-resin-forest text-white font-medium text-sm hover:bg-resin-charcoal transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isConnecting ? 'Adding…' : 'Add connection'}
                    </button>
                    <button
                        type="button"
                        onclick={closePanel}
                        class="flex-1 px-4 py-2 rounded-lg border border-resin-charcoal/8 text-resin-charcoal font-medium text-sm hover:bg-resin-raised transition-colors"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    {/if}

    <SvelteFlow
        {nodes}
        {edges}
        {nodeTypes}
        onnodedragstop={onNodeDragStop}
        onconnect={onConnect}
        ondelete={onDelete}
        onnodeclick={onNodeClick}
        ondragover={onDragOver}
        ondrop={onDrop}
        fitView
    >
        <Controls />
        <Background variant={BackgroundVariant.Dots} gap={24} size={2} />
        <MiniMap />
    </SvelteFlow>
</div>

<style>
    /* Custom Svelte Flow Overrides */
    :global(.svelte-flow__panel) {
        margin: 20px;
    }
    :global(.svelte-flow__controls) {
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 10px;
        overflow: hidden;
    }
    :global(.svelte-flow__controls-button) {
        border-bottom: 1px solid rgba(37, 35, 31, 0.08);
        background: #FDFBF7;
        color: #5E554A;
    }
    :global(.svelte-flow__controls-button:hover) {
        background: #EFE9DF;
    }
</style>
