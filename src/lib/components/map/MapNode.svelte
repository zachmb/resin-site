<script lang="ts">
    import { Handle, Position } from "@xyflow/svelte";
    import { X } from "lucide-svelte";
    let { id, data } = $props<{ id: string; data: { label: string; onDelete: (id: string) => void } }>();
</script>

<div class="map-node">
    <button class="delete-btn" onclick={() => data.onDelete(id)} aria-label="Remove from map"><X size={12} strokeWidth={2} /></button>
    <Handle type="target" position={Position.Left} />
    <p>{data.label}</p>
    <Handle type="source" position={Position.Right} />
</div>

<style>
    .map-node {
        position: relative;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 12px;
        padding: 8px 12px;
        font-weight: 500;
        color: #25231F;
        min-width: 120px;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }
    .delete-btn {
        position: absolute;
        top: -6px;
        right: -6px;
        width: 20px;
        height: 20px;
        background: #25231F;
        color: white;
        border-radius: 50%;
        border: none;
        cursor: pointer;
        font-size: 12px;
        line-height: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .map-node:hover .delete-btn {
        opacity: 1;
    }
    p {
        margin: 0;
        font-size: 14px;
    }
</style>
